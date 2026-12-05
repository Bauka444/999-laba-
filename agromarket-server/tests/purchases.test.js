// tests/purchases.test.js — заказы из корзины: транзакции, остатки, права, гонка
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { pool } from '../db/pool.js';
import {
  createBuyer, createStockProduct, stockOf, purchasesCountOf, cleanup, getAdminToken,
} from './helpers.js';

const address = 'Астана, ул. Женис, 62';
const buy = (token, body) =>
  request(app).post('/api/purchases').set('Authorization', `Bearer ${token}`).send(body);
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

let buyer; let buyer2; let adminToken;
const productIds = [];
async function newProduct(opts) {
  const id = await createStockProduct(opts);
  productIds.push(id);
  return id;
}

beforeAll(async () => {
  buyer = await createBuyer();
  buyer2 = await createBuyer();
  adminToken = await getAdminToken();
});
afterAll(async () => {
  await cleanup({ buyerIds: [buyer.id, buyer2.id], productIds });   // пул закрывает tests/setup.js
});

describe('POST /api/purchases', () => {
  it('создаёт заказ, считает сумму и уменьшает остаток', async () => {
    const honey = await newProduct({ price: 3500, stock: 10 });
    const res = await buy(buyer.token, { items: [{ productId: honey, quantity: 2 }], address });

    expect(res.status).toBe(201);
    expect(res.body.total).toBe(7000);
    expect(res.body.status).toBe('new');
    expect(await stockOf(honey)).toBe(8);
  });

  it('цену из запроса игнорирует — считает по базе', async () => {
    const honey = await newProduct({ price: 3500, stock: 10 });
    const res = await buy(buyer.token, { items: [{ productId: honey, quantity: 1, price: 1 }], address, total: 1 });

    expect(res.status).toBe(201);
    expect(res.body.total).toBe(3500);
  });

  it('одинаковые позиции складывает', async () => {
    const honey = await newProduct({ price: 100, stock: 10 });
    const res = await buy(buyer.token, {
      items: [{ productId: honey, quantity: 2 }, { productId: honey, quantity: 3 }], address,
    });

    expect(res.status).toBe(201);
    expect(res.body.items).toEqual([expect.objectContaining({ productId: honey, quantity: 5 })]);
    expect(await stockOf(honey)).toBe(5);
  });

  it('не хватает одного товара — 409, и НИЧЕГО не меняется (откат)', async () => {
    const honey = await newProduct({ price: 3500, stock: 10 });
    const potato = await newProduct({ price: 250, stock: 1 });
    const before = await purchasesCountOf(buyer.id);

    const res = await buy(buyer.token, {
      items: [{ productId: honey, quantity: 2 }, { productId: potato, quantity: 5 }], address,
    });

    expect(res.status).toBe(409);
    expect(res.body.details).toEqual([expect.objectContaining({ productId: potato, available: 1 })]);
    expect(await stockOf(honey)).toBe(10);               // мёд не списан, хотя его хватало
    expect(await purchasesCountOf(buyer.id)).toBe(before);
  });

  it('пустая корзина и количество 0 — 400 с details', async () => {
    const honey = await newProduct();
    const empty = await buy(buyer.token, { items: [], address });
    expect(empty.status).toBe(400);
    expect(empty.body.details[0]).toMatchObject({ field: 'items', message: 'Корзина пуста' });

    const zero = await buy(buyer.token, { items: [{ productId: honey, quantity: 0 }], address });
    expect(zero.status).toBe(400);
  });

  it('слишком короткий адрес — 400 с полем address', async () => {
    const honey = await newProduct();
    const res = await buy(buyer.token, { items: [{ productId: honey, quantity: 1 }], address: 'ул' });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field)).toContain('address');
  });

  it('несуществующий товар — 404', async () => {
    const res = await buy(buyer.token, { items: [{ productId: 2_000_000_000, quantity: 1 }], address });
    expect(res.status).toBe(404);
  });

  it('без токена — 401', async () => {
    const honey = await newProduct();
    const res = await request(app).post('/api/purchases').send({ items: [{ productId: honey, quantity: 1 }], address });
    expect(res.status).toBe(401);
  });

  it('гонка: последняя единица товара — покупают двое одновременно, продаётся один раз', async () => {
    const potato = await newProduct({ price: 250, stock: 1 });
    // «держим» строку товара в отдельной транзакции, чтобы оба заказа гарантированно пришли одновременно
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM products WHERE id = $1 FOR UPDATE', [potato]);

    const body = { items: [{ productId: potato, quantity: 1 }], address };
    const pending = Promise.all([buy(buyer.token, body), buy(buyer2.token, body)]);
    await new Promise((r) => setTimeout(r, 300)); // оба запроса дошли до базы и ждут
    await blocker.query('COMMIT');
    blocker.release();

    const results = await pending;
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(potato)).toBe(0);
  });
});

describe('GET /api/purchases/my и /incoming', () => {
  it('покупатель видит только свои заказы', async () => {
    const honey = await newProduct({ name: 'Мёд-мои', price: 3500, stock: 10 });
    await buy(buyer.token, { items: [{ productId: honey, quantity: 1 }], address });
    await buy(buyer2.token, { items: [{ productId: honey, quantity: 3 }], address });

    const res = await request(app).get('/api/purchases/my').set(bearer(buyer2.token));
    expect(res.status).toBe(200);
    const mine = res.body.filter((o) => o.items.some((i) => i.productId === honey));
    expect(mine).toHaveLength(1);
    expect(mine[0].items[0]).toMatchObject({ quantity: 3, price: 3500 });
  });

  it('админ видит заказы покупателей, обычный пользователь — 403', async () => {
    const honey = await newProduct({ price: 3500, stock: 10 });
    await buy(buyer.token, { items: [{ productId: honey, quantity: 1 }], address });

    const admin = await request(app).get('/api/purchases/incoming').set(bearer(adminToken));
    expect(admin.status).toBe(200);
    expect(admin.body.some((r) => r.quantity === 1 && r.buyerName === 'Покупатель')).toBe(true);

    const user = await request(app).get('/api/purchases/incoming').set(bearer(buyer.token));
    expect(user.status).toBe(403);
  });
});

describe('POST /api/purchases/:id/cancel', () => {
  const cancel = (token, id) => request(app).post(`/api/purchases/${id}/cancel`).set(bearer(token));

  it('отмена возвращает остаток', async () => {
    const honey = await newProduct({ price: 100, stock: 10 });
    const { body: order } = await buy(buyer.token, { items: [{ productId: honey, quantity: 4 }], address });
    expect(await stockOf(honey)).toBe(6);

    const res = await cancel(buyer.token, order.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: order.id, status: 'cancelled' });
    expect(await stockOf(honey)).toBe(10);
  });

  it('чужой заказ — 404, и остаток не меняется', async () => {
    const honey = await newProduct({ price: 100, stock: 10 });
    const { body: order } = await buy(buyer.token, { items: [{ productId: honey, quantity: 2 }], address });

    const res = await cancel(buyer2.token, order.id);
    expect(res.status).toBe(404);
    expect(await stockOf(honey)).toBe(8);
  });

  it('повторная отмена — 409, остаток возвращается только один раз', async () => {
    const honey = await newProduct({ price: 100, stock: 10 });
    const { body: order } = await buy(buyer.token, { items: [{ productId: honey, quantity: 2 }], address });
    await cancel(buyer.token, order.id);

    const again = await cancel(buyer.token, order.id);
    expect(again.status).toBe(409);
    expect(await stockOf(honey)).toBe(10);
  });

  it('некорректный id → 400, без токена → 401', async () => {
    expect((await cancel(buyer.token, 'abc')).status).toBe(400);
    expect((await request(app).post('/api/purchases/1/cancel')).status).toBe(401);
  });
});

describe('Товары с остатками', () => {
  it('нельзя удалить товар, который есть в заказах — 409', async () => {
    const honey = await newProduct({ price: 100, stock: 10 });
    await buy(buyer.token, { items: [{ productId: honey, quantity: 1 }], address });

    const res = await request(app).delete(`/api/products/${honey}`).set(bearer(adminToken));
    expect(res.status).toBe(409);
  });

  it('админ задаёт остаток при создании; отрицательный остаток — 400', async () => {
    const ok = await request(app).post('/api/products').set(bearer(adminToken))
      .send({ name: 'Сыр с остатком', price: 4200, stock: 7 });
    expect(ok.status).toBe(201);
    expect(ok.body.stock).toBe(7);
    productIds.push(ok.body.id);

    const bad = await request(app).post('/api/products').set(bearer(adminToken))
      .send({ name: 'Сыр', price: 4200, stock: -1 });
    expect(bad.status).toBe(400);
    expect(bad.body.details.map((d) => d.field)).toContain('stock');
  });
});

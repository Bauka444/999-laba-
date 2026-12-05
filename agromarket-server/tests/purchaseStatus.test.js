// tests/purchaseStatus.test.js — фича ЛР14: статусы заказа и история
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { createBuyer, createStockProduct, cleanup, getAdminToken } from './helpers.js';

const address = 'Астана, ул. Женис, 62';
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const setStatus = (token, id, status) =>
  request(app).patch(`/api/purchases/${id}/status`).set(bearer(token)).send({ status });
const history = (token, id) => request(app).get(`/api/purchases/${id}/history`).set(bearer(token));

let buyer; let stranger; let adminToken; let productId;

async function newOrder() {
  const res = await request(app).post('/api/purchases').set(bearer(buyer.token))
    .send({ items: [{ productId, quantity: 1 }], address });
  return res.body.id;
}

beforeAll(async () => {
  buyer = await createBuyer();
  stranger = await createBuyer();
  adminToken = await getAdminToken();
  productId = await createStockProduct({ price: 100, stock: 50 });
});
afterAll(async () => {
  await cleanup({ buyerIds: [buyer.id, stranger.id], productIds: [productId] });
});

describe('PATCH /api/purchases/:id/status', () => {
  it('конвейер new → confirmed → shipped, и история фиксирует каждый шаг по порядку', async () => {
    const id = await newOrder();
    expect((await setStatus(adminToken, id, 'confirmed')).body).toEqual({ id, status: 'confirmed' });
    expect((await setStatus(adminToken, id, 'shipped')).status).toBe(200);

    const res = await history(adminToken, id);
    expect(res.status).toBe(200);
    expect(res.body.map((h) => [h.from, h.to])).toEqual([['new', 'confirmed'], ['confirmed', 'shipped']]);
    expect(res.body[0].changedBy).toBe('Администратор');
  });

  it('нельзя перескочить через ступеньку: new → shipped даёт 409 со списком допустимых', async () => {
    const id = await newOrder();
    const res = await setStatus(adminToken, id, 'shipped');
    expect(res.status).toBe(409);
    expect(res.body.allowed).toEqual(['confirmed']);
    expect((await history(adminToken, id)).body).toEqual([]);   // ничего не записано
  });

  it('повторный переход и откат назад — 409; несуществующий статус — 400', async () => {
    const id = await newOrder();
    await setStatus(adminToken, id, 'confirmed');
    expect((await setStatus(adminToken, id, 'confirmed')).status).toBe(409);
    expect((await setStatus(adminToken, id, 'new')).status).toBe(400);
    expect((await setStatus(adminToken, id, 'wat')).status).toBe(400);
  });

  it('обычный покупатель не может менять статус (даже своего заказа) — 403; без токена — 401', async () => {
    const id = await newOrder();
    expect((await setStatus(buyer.token, id, 'confirmed')).status).toBe(403);
    expect((await request(app).patch(`/api/purchases/${id}/status`).send({ status: 'confirmed' })).status).toBe(401);
  });

  it('несуществующий заказ — 404, неверный id — 400', async () => {
    expect((await setStatus(adminToken, 2_000_000_000, 'confirmed')).status).toBe(404);
    expect((await setStatus(adminToken, 'abc', 'confirmed')).status).toBe(400);
  });

  it('подтверждённый заказ покупатель уже не может отменить — 409', async () => {
    const id = await newOrder();
    await setStatus(adminToken, id, 'confirmed');
    const res = await request(app).post(`/api/purchases/${id}/cancel`).set(bearer(buyer.token));
    expect(res.status).toBe(409);
  });
});

describe('GET /api/purchases/:id/history', () => {
  it('владелец видит историю своего заказа', async () => {
    const id = await newOrder();
    await setStatus(adminToken, id, 'confirmed');
    const res = await history(buyer.token, id);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('чужой покупатель получает 404 — как будто заказа нет', async () => {
    const id = await newOrder();
    expect((await history(stranger.token, id)).status).toBe(404);
  });
});

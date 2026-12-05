import request from 'supertest';
import app from '../app.js';

// Уникальный e-mail: тесты можно запускать сколько угодно раз без 409
export function uniqueEmail(prefix = 'user') {
  return `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}@test.kz`;
}

// Регистрирует нового покупателя и возвращает его токен
export async function getUserToken() {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Тестовый покупатель', email: uniqueEmail(), password: 'qwerty123' });
  return res.body.token;
}

// Входит администратором (данные из .env.test) и возвращает токен
export async function getAdminToken() {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  return res.body.token;
}

// ---------- Помощники для тестов заказов (ЛР13) ----------
import { pool } from '../db/pool.js';

// Новый покупатель: { id, token }
export async function createBuyer() {
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Покупатель', email: uniqueEmail('buyer'), password: 'qwerty123' });
  return { id: reg.body.user.id, token: reg.body.token };
}

// Товар со своим остатком (прямо в базе); возвращает id
export async function createStockProduct({ name = 'Тест-товар', price = 100, stock = 10 } = {}) {
  const { rows } = await pool.query(
    'INSERT INTO products (name, price, stock) VALUES ($1, $2, $3) RETURNING id',
    [`${name} ${Date.now()}${Math.floor(Math.random() * 1000)}`, price, stock],
  );
  return rows[0].id;
}

export const stockOf = async (id) =>
  (await pool.query('SELECT stock FROM products WHERE id = $1', [id])).rows[0].stock;

export const purchasesCountOf = async (buyerId) =>
  Number((await pool.query('SELECT count(*) FROM purchases WHERE buyer_id = $1', [buyerId])).rows[0].count);

// Убрать за собой: заказы покупателей (позиции удаляются каскадом) и тестовые товары
export async function cleanup({ buyerIds = [], productIds = [] }) {
  await pool.query('DELETE FROM purchases WHERE buyer_id = ANY($1::int[])', [buyerIds]);
  await pool.query('DELETE FROM products WHERE id = ANY($1::int[])', [productIds]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [buyerIds]);
}

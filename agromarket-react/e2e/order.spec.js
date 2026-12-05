import { test, expect } from '@playwright/test';

// ЛР13: сценарий покупателя целиком. Меняет данные (создаёт пользователя и заказ, списывает остаток),
// поэтому запускается на ЛОКАЛЬНОМ API с базой для разработки (после db/seed_stock.sql: остатки > 0).
// В проекте одна страница без роутера, поэтому корзина и заказы — секции #cart и #orders.
test('покупатель кладёт товар в корзину и оформляет заказ', async ({ page }) => {
  const email = `buyer${Date.now()}@test.kz`;
  await page.goto('/');

  // регистрация через форму входа
  const auth = page.locator('.login-form');
  await auth.getByRole('button', { name: /нет аккаунта/i }).click();
  await auth.getByLabel('Имя', { exact: true }).fill('E2E Покупатель');
  await auth.getByLabel('Email').fill(email);
  await auth.getByLabel('Пароль').fill('12345678');
  await auth.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page.getByText(/Вы вошли как/)).toContainText('E2E Покупатель');

  // первая карточка, товар которой есть в наличии
  const card = page.getByTestId('product-card')
    .filter({ has: page.getByRole('button', { name: 'В корзину', disabled: false }) })
    .first();
  const name = await card.getByRole('heading').innerText();
  await card.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByText(/Корзина: 1/)).toBeVisible();

  // оформление
  const cart = page.locator('#cart');
  await expect(cart.getByRole('cell', { name, exact: true })).toBeVisible();
  await cart.getByLabel(/адрес доставки/i).fill('Астана, ул. Женис, 62');
  await cart.getByRole('button', { name: /оформить заказ/i }).click();

  // заказ появился в «Моих заказах», корзина пуста
  const orders = page.locator('#orders');
  await expect(orders.getByRole('status')).toContainText(/Заказ №\d+ оформлен/);
  await expect(orders.getByText(name).first()).toBeVisible();
  await expect(page.getByText(/Корзина: 0/)).toBeVisible();
});

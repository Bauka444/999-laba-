import { test, expect } from '@playwright/test';

// ЛР14: администратор подтверждает заказ, покупатель видит новый статус.
// Нужны ADMIN_EMAIL и ADMIN_PASSWORD локального API; без них сценарий пропускается.
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'Задайте ADMIN_EMAIL и ADMIN_PASSWORD локального API');

test('администратор подтверждает заказ — статус меняется, следующий шаг «Отправить»', async ({ page }) => {
  await page.goto('/');
  const auth = page.locator('.login-form');
  await auth.getByLabel('Email').fill(ADMIN_EMAIL);
  await auth.getByLabel('Пароль').fill(ADMIN_PASSWORD);
  await auth.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByText(/Вы вошли как/)).toBeVisible();

  const incoming = page.locator('#incoming');
  const confirm = incoming.getByRole('button', { name: /Подтвердить заказ/ }).first();
  await expect(confirm).toBeVisible();   // нужен хотя бы один новый заказ (сначала выполните order.spec.js)
  const label = await confirm.innerText();
  const id = label.match(/№(\d+)/)[1];

  await confirm.click();
  await expect(incoming.getByText(`Заказ №${id} — Подтверждён`)).toBeVisible();
  await expect(incoming.getByRole('button', { name: `Отправить заказ №${id}` })).toBeVisible();
});

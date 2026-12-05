import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { server, useMswServer } from '../test/server';
import CartPage from './CartPage';
import { renderWithProviders } from '../test/utils';

useMswServer();

const cart = [
  { productId: 1, name: 'Мёд гречишный', price: 3500, quantity: 2 },
  { productId: 2, name: 'Картофель молодой', price: 250, quantity: 4 },
];
const buyer = { id: 5, name: 'Айгерим', role: 'user' };

function renderCart({ user = buyer, onOrdered } = {}) {
  localStorage.setItem('cart', JSON.stringify(cart));
  localStorage.setItem('token', 'test-token');
  return renderWithProviders(<CartPage user={user} onOrdered={onOrdered} />);
}

async function checkout(user) {
  await user.type(screen.getByLabelText(/адрес доставки/i), 'Астана, ул. Женис, 62');
  await user.click(screen.getByRole('button', { name: /оформить заказ/i }));
}

describe('CartPage', () => {
  test('пустая корзина — сообщение и ссылка в каталог', () => {
    renderWithProviders(<CartPage user={buyer} />);
    expect(screen.getByText(/корзина пуста/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /в каталог/i })).toHaveAttribute('href', '#catalog');
  });

  test('показывает позиции и итог', () => {
    renderCart();
    expect(screen.getByText('Мёд гречишный')).toBeInTheDocument();
    expect(screen.getByTestId('cart-total')).toHaveTextContent(/8\s?000/); // 2×3500 + 4×250
  });

  test('«+» и «−» меняют количество и пересчитывают итог', async () => {
    const user = userEvent.setup();
    renderCart();
    await user.click(screen.getByRole('button', { name: 'Больше: Картофель молодой' }));
    expect(screen.getByTestId('cart-total')).toHaveTextContent(/8\s?250/);
    await user.click(screen.getByRole('button', { name: 'Меньше: Мёд гречишный' }));
    expect(screen.getByTestId('cart-total')).toHaveTextContent(/4\s?750/);
    expect(screen.getByRole('button', { name: 'Меньше: Мёд гречишный' })).toBeDisabled(); // меньше 1 нельзя
  });

  test('«Удалить» убирает позицию из корзины', async () => {
    const user = userEvent.setup();
    renderCart();
    await user.click(screen.getByRole('button', { name: 'Удалить Мёд гречишный' }));
    expect(screen.queryByText('Мёд гречишный')).not.toBeInTheDocument();
    expect(screen.getByTestId('cart-total')).toHaveTextContent(/1\s?000/);
  });

  test('успешный заказ: в запросе нет цен, корзина очищается, вызывается onOrdered', async () => {
    let sent;
    let auth;
    server.use(http.post('*/api/purchases', async ({ request }) => {
      sent = await request.json();
      auth = request.headers.get('authorization');
      return HttpResponse.json({ id: 42, status: 'new', total: 8000 }, { status: 201 });
    }));
    const onOrdered = vi.fn();
    const user = userEvent.setup();
    renderCart({ onOrdered });
    await checkout(user);

    await waitFor(() => expect(onOrdered).toHaveBeenCalledWith(42));
    expect(sent).toEqual({
      address: 'Астана, ул. Женис, 62',
      items: [{ productId: 1, quantity: 2 }, { productId: 2, quantity: 4 }],   // только id и количество
    });
    expect(auth).toBe('Bearer test-token');
    expect(JSON.parse(localStorage.getItem('cart'))).toEqual([]);
  });

  test('товара не хватило (409) — понятное сообщение, корзина не очищается', async () => {
    server.use(http.post('*/api/purchases', () => HttpResponse.json(
      { error: 'Недостаточно товара', details: [{ productId: 2, name: 'Картофель молодой', available: 1 }] },
      { status: 409 })));
    const user = userEvent.setup();
    renderCart();
    await checkout(user);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Недостаточно товара');
    expect(alert).toHaveTextContent('Картофель молодой: в наличии 1 шт.');
    expect(JSON.parse(localStorage.getItem('cart'))).toHaveLength(2);
  });

  test('ошибка валидации (400): сообщения из details выводятся списком', async () => {
    server.use(http.post('*/api/purchases', () => HttpResponse.json(
      { error: 'Ошибка валидации', details: [{ field: 'address', message: 'Укажите адрес доставки' }] },
      { status: 400 })));
    const user = userEvent.setup();
    renderCart();
    await checkout(user);
    expect(await screen.findByText('Укажите адрес доставки')).toBeInTheDocument();
  });

  test('пока заказ отправляется, кнопка неактивна', async () => {
    server.use(http.post('*/api/purchases', async () => {
      await delay(200);
      return HttpResponse.json({ id: 1 }, { status: 201 });
    }));
    const onOrdered = vi.fn();
    const user = userEvent.setup();
    renderCart({ onOrdered });
    await checkout(user);
    expect(screen.getByRole('button', { name: /отправляем/i })).toBeDisabled();
    await waitFor(() => expect(onOrdered).toHaveBeenCalled());
  });

  test('не вошёл — вместо формы подсказка войти', () => {
    renderCart({ user: null });
    expect(screen.queryByRole('button', { name: /оформить заказ/i })).not.toBeInTheDocument();
    expect(screen.getByText(/войдите/i)).toBeInTheDocument();
  });
});

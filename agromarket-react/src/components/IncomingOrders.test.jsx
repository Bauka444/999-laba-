import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server, useMswServer } from '../test/server';
import IncomingOrders from './IncomingOrders';

useMswServer();

const rows = [
  { orderId: 3, status: 'new', buyerName: 'Айгерим', address: 'Астана', product: 'Мёд гречишный', quantity: 2, price: 3500 },
  { orderId: 3, status: 'new', buyerName: 'Айгерим', address: 'Астана', product: 'Картофель', quantity: 4, price: 250 },
  { orderId: 2, status: 'shipped', buyerName: 'Данияр', address: 'Алматы', product: 'Мёд гречишный', quantity: 1, price: 3500 },
];

describe('IncomingOrders (для администратора)', () => {
  beforeEach(() => localStorage.setItem('token', 'admin-token'));

  test('строки позиций собираются в заказы с покупателем и позициями', async () => {
    server.use(http.get('*/api/purchases/incoming', () => HttpResponse.json(rows)));
    render(<IncomingOrders />);

    expect(await screen.findByText('Заказ №3 — Новый')).toBeInTheDocument();
    expect(screen.getAllByTestId('incoming-order')).toHaveLength(2);   // 3 строки → 2 заказа
    expect(screen.getByText(/Мёд гречишный × 2/)).toBeInTheDocument();
    expect(screen.getByText(/Картофель × 4/)).toBeInTheDocument();
  });

  test('нет заказов — «Заказов пока нет»', async () => {
    render(<IncomingOrders />);
    expect(await screen.findByText('Заказов пока нет')).toBeInTheDocument();
  });

  test('нет прав (403) — сообщение об ошибке', async () => {
    server.use(http.get('*/api/purchases/incoming', () => HttpResponse.json({ error: 'Недостаточно прав' }, { status: 403 })));
    render(<IncomingOrders />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Недостаточно прав');
  });

  test('«Подтвердить» шлёт PATCH со статусом confirmed и обновляет заказ', async () => {
    let sent;
    server.use(
      http.get('*/api/purchases/incoming', () => HttpResponse.json(rows)),
      http.patch('*/api/purchases/3/status', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: 3, status: 'confirmed' });
      }),
    );
    const user = userEvent.setup();
    render(<IncomingOrders />);
    await user.click(await screen.findByRole('button', { name: 'Подтвердить заказ №3' }));

    expect(await screen.findByText('Заказ №3 — Подтверждён')).toBeInTheDocument();
    expect(sent).toEqual({ status: 'confirmed' });
    expect(screen.getByRole('button', { name: 'Отправить заказ №3' })).toBeInTheDocument();   // следующий шаг конвейера
  });

  test('у отправленного заказа кнопок нет', async () => {
    server.use(http.get('*/api/purchases/incoming', () => HttpResponse.json(rows)));
    render(<IncomingOrders />);
    await screen.findByText('Заказ №2 — Отправлен');
    expect(screen.queryByRole('button', { name: /заказ №2/ })).not.toBeInTheDocument();
  });

  test('сервер отклонил переход (409) — ошибка показана, статус не изменился', async () => {
    server.use(
      http.get('*/api/purchases/incoming', () => HttpResponse.json(rows)),
      http.patch('*/api/purchases/3/status', () => HttpResponse.json(
        { error: 'Нельзя перевести заказ из «confirmed» в «confirmed»', allowed: ['shipped'] }, { status: 409 })),
    );
    const user = userEvent.setup();
    render(<IncomingOrders />);
    await user.click(await screen.findByRole('button', { name: 'Подтвердить заказ №3' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Нельзя перевести заказ');
    expect(screen.getByText('Заказ №3 — Новый')).toBeInTheDocument();
  });
});

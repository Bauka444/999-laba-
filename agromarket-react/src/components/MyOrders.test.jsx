import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { server, useMswServer } from '../test/server';
import MyOrders from './MyOrders';

useMswServer();

const orders = [
  { id: 7, status: 'new', total: 7000, address: 'Астана, ул. Женис, 62', created_at: '2026-11-20T10:00:00Z',
    items: [{ productId: 1, name: 'Мёд гречишный', quantity: 2, price: 3500 }] },
  { id: 6, status: 'shipped', total: 250, address: 'Астана', created_at: '2026-11-19T10:00:00Z',
    items: [{ productId: 2, name: 'Картофель молодой', quantity: 1, price: 250 }] },
];

describe('MyOrders', () => {
  beforeEach(() => localStorage.setItem('token', 'test-token'));

  test('загрузка → список заказов с позициями и суммой', async () => {
    server.use(http.get('*/api/purchases/my', async () => {
      await delay(50);
      return HttpResponse.json(orders);
    }));
    render(<MyOrders />);

    expect(screen.getByText('Загрузка…')).toBeInTheDocument();
    expect(await screen.findByText('Заказ №7 — Новый')).toBeInTheDocument();
    expect(screen.getByText(/Мёд гречишный × 2/)).toBeInTheDocument();
    expect(screen.getAllByTestId('order')).toHaveLength(2);
  });

  test('заказов нет — «Заказов пока нет»', async () => {
    render(<MyOrders />);
    expect(await screen.findByText('Заказов пока нет')).toBeInTheDocument();
  });

  test('ошибка сервера — сообщение в role="alert"', async () => {
    server.use(http.get('*/api/purchases/my', () => HttpResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })));
    render(<MyOrders />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Внутренняя ошибка сервера');
  });

  test('сообщение «Заказ №42 оформлен» после оформления', async () => {
    render(<MyOrders createdId={42} />);
    expect(await screen.findByRole('status')).toHaveTextContent('Заказ №42 оформлен');
  });

  test('«Отменить» есть только у нового заказа; после отмены статус меняется и вызывается onChanged', async () => {
    server.use(
      http.get('*/api/purchases/my', () => HttpResponse.json(orders)),
      http.post('*/api/purchases/7/cancel', () => HttpResponse.json({ id: 7, status: 'cancelled' })),
    );
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<MyOrders onChanged={onChanged} />);

    await screen.findByText('Заказ №7 — Новый');
    expect(screen.queryByRole('button', { name: 'Отменить заказ №6' })).not.toBeInTheDocument();   // shipped
    await user.click(screen.getByRole('button', { name: 'Отменить заказ №7' }));

    expect(await screen.findByText('Заказ №7 — Отменён')).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  test('отмена не удалась (409) — показывается ошибка, статус не меняется', async () => {
    server.use(
      http.get('*/api/purchases/my', () => HttpResponse.json(orders)),
      http.post('*/api/purchases/7/cancel', () => HttpResponse.json({ error: 'Заказ уже нельзя отменить' }, { status: 409 })),
    );
    const user = userEvent.setup();
    render(<MyOrders />);
    await user.click(await screen.findByRole('button', { name: 'Отменить заказ №7' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Заказ уже нельзя отменить');
    expect(screen.getByText('Заказ №7 — Новый')).toBeInTheDocument();
  });
});

// «Мои заказы»: список покупок текущего пользователя, отмена нового заказа
import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

const money = (n) => `${Number(n).toLocaleString('ru-RU')} ₸`;
const STATUS = { new: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен', cancelled: 'Отменён' };

export default function MyOrders({ refreshKey = 0, createdId = null, onChanged = () => {} }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch('/purchases/my')
      .then((data) => { if (!cancelled) { setOrders(data); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err.message || 'Не удалось загрузить заказы'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  async function handleCancel(id) {
    setError(null);
    try {
      await apiFetch(`/purchases/${id}/cancel`, { method: 'POST' });
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: 'cancelled' } : o)));
      onChanged();   // остатки вернулись — каталог нужно обновить
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section id="orders" className="orders">
      <h2>Мои заказы</h2>
      {createdId && <p className="status" role="status">Заказ №{createdId} оформлен</p>}
      {loading && <p className="status">Загрузка…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!loading && !error && orders.length === 0 && <p className="status">Заказов пока нет</p>}

      {orders.map((o) => (
        <article key={o.id} className="order" data-testid="order">
          <h3>Заказ №{o.id} — {STATUS[o.status] ?? o.status}</h3>
          <p>{new Date(o.created_at).toLocaleDateString('ru-RU')} · {o.address}</p>
          <ul>
            {o.items.map((i) => (
              <li key={i.productId}>{i.name} × {i.quantity} = {money(i.price * i.quantity)}</li>
            ))}
          </ul>
          <p>Итого: <strong>{money(o.total)}</strong></p>
          {o.status === 'new' && (
            <button type="button" onClick={() => handleCancel(o.id)}>Отменить заказ №{o.id}</button>
          )}
        </article>
      ))}
    </section>
  );
}

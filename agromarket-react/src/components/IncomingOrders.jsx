// «Заказы покупателей» — только для администратора (продавца): смена статуса по конвейеру
import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

const money = (n) => `${Number(n).toLocaleString('ru-RU')} ₸`;
const STATUS = { new: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен', cancelled: 'Отменён' };
// Следующий шаг конвейера. Это удобство интерфейса: настоящая проверка переходов — на сервере (409)
const NEXT = { new: { to: 'confirmed', label: 'Подтвердить' }, confirmed: { to: 'shipped', label: 'Отправить' } };

// Сервер отдаёт по строке на позицию; собираем строки в заказы
function groupByOrder(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.orderId)) {
      map.set(r.orderId, { id: r.orderId, status: r.status, buyerName: r.buyerName, address: r.address, items: [] });
    }
    map.get(r.orderId).items.push({ product: r.product, quantity: r.quantity, price: r.price });
  }
  return [...map.values()];
}

export default function IncomingOrders({ refreshKey = 0 }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch('/purchases/incoming')
      .then((data) => { if (!cancelled) { setOrders(groupByOrder(data)); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err.message || 'Не удалось загрузить заказы'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  async function handleNext(order) {
    setBusyId(order.id);
    setError(null);
    try {
      const { status } = await apiFetch(`/purchases/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: NEXT[order.status].to }),
      });
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status } : o)));
    } catch (err) {
      setError(err.message);   // например, 409: статус уже сменил другой администратор
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section id="incoming" className="orders">
      <h2>Заказы покупателей</h2>
      {loading && <p className="status">Загрузка…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!loading && !error && orders.length === 0 && <p className="status">Заказов пока нет</p>}

      {orders.map((o) => (
        <article key={o.id} className="order" data-testid="incoming-order">
          <h3>Заказ №{o.id} — {STATUS[o.status] ?? o.status}</h3>
          <p>{o.buyerName} · {o.address}</p>
          <ul>
            {o.items.map((i) => (
              <li key={i.product}>{i.product} × {i.quantity} = {money(i.price * i.quantity)}</li>
            ))}
          </ul>
          {NEXT[o.status] && (
            <button type="button" disabled={busyId === o.id} onClick={() => handleNext(o)}>
              {NEXT[o.status].label} заказ №{o.id}
            </button>
          )}
        </article>
      ))}
    </section>
  );
}

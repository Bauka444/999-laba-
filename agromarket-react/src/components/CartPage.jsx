// Корзина и оформление заказа (секция #cart на странице)
import { useState } from 'react';
import { apiFetch } from '../api.js';
import { useCart } from '../context/CartContext';

const money = (n) => `${n.toLocaleString('ru-RU')} ₸`;

export default function CartPage({ user, onOrdered = () => {} }) {
  const { items, setQuantity, clear, total } = useCart();
  const [address, setAddress] = useState('');
  const [error, setError] = useState(null); // { message, details: [] }
  const [sending, setSending] = useState(false);

  if (items.length === 0) {
    return (
      <section id="cart" className="cart-page">
        <h2>Корзина</h2>
        <p>Корзина пуста. <a href="#catalog">Перейти в каталог</a></p>
      </section>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      // отправляем только id и количество: цену и сумму считает сервер
      const order = await apiFetch('/purchases', {
        method: 'POST',
        body: JSON.stringify({
          address,
          items: items.map(({ productId, quantity }) => ({ productId, quantity })),
        }),
      });
      clear();
      setAddress('');
      onOrdered(order.id);
    } catch (err) {
      setError({ message: err.message || 'Не удалось оформить заказ', details: err.details ?? [] });
    } finally {
      setSending(false);
    }
  }

  return (
    <section id="cart" className="cart-page">
      <h2>Корзина</h2>
      <table>
        <thead>
          <tr><th>Товар</th><th>Цена</th><th>Количество</th><th>Сумма</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.productId}>
              <td>{i.name}</td>
              <td>{money(i.price)}</td>
              <td>
                <button type="button" aria-label={`Меньше: ${i.name}`} disabled={i.quantity <= 1}
                  onClick={() => setQuantity(i.productId, i.quantity - 1)}>−</button>
                <span> {i.quantity} </span>
                <button type="button" aria-label={`Больше: ${i.name}`}
                  onClick={() => setQuantity(i.productId, i.quantity + 1)}>+</button>
              </td>
              <td>{money(i.price * i.quantity)}</td>
              <td>
                <button type="button" onClick={() => setQuantity(i.productId, 0)}>Удалить {i.name}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Итого: <strong data-testid="cart-total">{money(total)}</strong></p>

      {error && (
        <div role="alert" className="error">
          <p>{error.message}</p>
          <ul>
            {error.details.map((d, idx) => (
              <li key={d.productId ?? `${d.field}-${idx}`}>
                {d.message ?? `${d.name}: в наличии ${d.available} шт.`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {user ? (
        <form onSubmit={handleSubmit} className="checkout-form">
          <label htmlFor="address">Адрес доставки</label>
          <input id="address" value={address} onChange={(e) => setAddress(e.target.value)} required minLength={5} />
          <button type="submit" disabled={sending}>{sending ? 'Отправляем…' : 'Оформить заказ'}</button>
        </form>
      ) : (
        <p>Войдите (форма вверху страницы), чтобы оформить заказ.</p>
      )}
    </section>
  );
}

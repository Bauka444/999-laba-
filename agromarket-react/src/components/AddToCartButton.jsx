// Кнопка «В корзину» в карточке товара
import { useCart } from '../context/CartContext';

export default function AddToCartButton({ product }) {
  const { items, add } = useCart();
  const inCart = items.find((i) => i.productId === product.id)?.quantity ?? 0;

  if (product.stock === 0) {
    return <button type="button" disabled>Нет в наличии</button>;
  }
  const limitReached = product.stock !== undefined && inCart >= product.stock;
  return (
    <>
      <button type="button" onClick={() => add(product)} disabled={limitReached}>
        В корзину
      </button>
      {inCart > 0 && <span> В корзине: {inCart}</span>}
    </>
  );
}

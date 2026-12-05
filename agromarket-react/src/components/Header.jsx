import { useCart } from '../context/CartContext';

function Header() {
  const { count } = useCart();
  return (
    <header className="site-header">
      <a href="#" className="logo">🌾 АгроМаркет</a>

      <nav>
        <ul className="nav-links">
          <li><a href="#catalog">Каталог</a></li>
          <li><a href="#delivery">Доставка</a></li>
          <li><a href="#contact">Контакты</a></li>
        </ul>
      </nav>

      <a href="#cart" className="cart">🛒 Корзина: {count}</a>
    </header>
  );
}

export default Header;

import { useState, useEffect } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import ProductCard from './components/ProductCard';
import ContactForm from './components/ContactForm';
import LoginForm from './components/LoginForm.jsx';
import AddProductForm from './components/AddProductForm.jsx';
import CartPage from './components/CartPage.jsx';
import MyOrders from './components/MyOrders.jsx';
import IncomingOrders from './components/IncomingOrders.jsx';
import { API_URL, apiFetch } from './api.js';

// Безопасное чтение пользователя: битый JSON в localStorage не должен ронять приложение
function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
}

function App() {
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [ordersVersion, setOrdersVersion] = useState(0);   // меняется после заказа/отмены → списки обновляются
  const [createdId, setCreatedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(readStoredUser);

  function handleLogin(user, token) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  }

  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }

  // Проверяем сохранённый токен при открытии страницы
  useEffect(() => {
    if (!localStorage.getItem('token')) return;   // не входили — проверять нечего
    apiFetch('/auth/me')
      .then((me) => {
        setUser(me);
        localStorage.setItem('user', JSON.stringify(me));
      })
      .catch(() => {});   // при 401 apiFetch сам выполнит выход
  }, []);

  async function loadProducts() {
    try {
      const response = await fetch(`${API_URL}/products?limit=100`);
      if (!response.ok) {
        throw new Error('Ошибка сервера: ' + response.status);
      }
      const data = await response.json();
      setProducts(data);
      setError(null);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setError('Не удалось загрузить товары');
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  // Заказ оформлен: остатки изменились — перечитываем каталог и список заказов
  function handleOrdered(id) {
    setCreatedId(id);
    setOrdersVersion((v) => v + 1);
    loadProducts();
  }

  // Заказ отменён: остатки вернулись
  function handleOrdersChanged() {
    setCreatedId(null);
    loadProducts();
  }

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <>
      <Header />

      <div className="auth-bar">
        {user ? (
          <>
            <span>Вы вошли как <b>{user.name}</b> ({user.role})</span>
            <button onClick={handleLogout}>Выйти</button>
          </>
        ) : (
          <LoginForm onLogin={handleLogin} />
        )}
      </div>

      <main className="page">
        <section id="catalog" className="catalog">
          <div className="catalog-toolbar">
            <h2>Каталог</h2>
            <input
              type="search"
              aria-label="Поиск товара"
              placeholder="Поиск товара..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {user?.role === 'admin' && (
            <AddProductForm onAdded={(p) => setProducts((prev) => [...prev, p])} />
          )}

          {loading && <p className="status">Загрузка...</p>}
          {error && <p className="error">{error}</p>}
          {!loading && !error && products.length === 0 && (
            <p className="status">Товаров пока нет</p>
          )}
          {!loading && !error && products.length > 0 && filteredProducts.length === 0 && (
            <p className="status">Ничего не найдено</p>
          )}

          <div className="product-grid">
            {!loading && !error &&
              filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  featured={product.id === 1}
                />
              ))}
          </div>
        </section>

        <CartPage user={user} onOrdered={handleOrdered} />

        {user && (
          <MyOrders refreshKey={ordersVersion} createdId={createdId} onChanged={handleOrdersChanged} />
        )}
        {user?.role === 'admin' && <IncomingOrders refreshKey={ordersVersion} />}

        <aside id="delivery" className="sidebar">
          <h3>Доставка</h3>
          <ul>
            <li>Астана — на следующий день</li>
            <li>Акмолинская область — 2–3 дня</li>
            <li>Бесплатно от 20 000 тг</li>
          </ul>
        </aside>

        <ContactForm />
      </main>

      <Footer />
    </>
  );
}

export default App;

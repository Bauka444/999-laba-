import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CartProvider } from '../context/CartContext';
import ProductCard from './ProductCard';
import { renderWithProviders } from '../test/utils';

const product = { id: 1, name: 'Мёд гречишный', price: 3500, category: 'Мёд', image: 'https://img.test/honey.jpg' };

describe('ProductCard', () => {
  test('показывает название, цену и картинку с alt', () => {
    renderWithProviders(<ProductCard product={product} />);

    expect(screen.getByRole('heading', { name: 'Мёд гречишный' })).toBeInTheDocument();
    expect(screen.getByText(/3500 тг/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Мёд гречишный' })).toHaveAttribute('src', 'https://img.test/honey.jpg');
  });

  test('без картинки показывает заглушку', () => {
    renderWithProviders(<ProductCard product={{ ...product, image: null }} />);
    expect(screen.getByRole('img')).toHaveAttribute('src', expect.stringContaining('placehold.co'));
  });

  test('кнопка «В корзину» кладёт товар в корзину и показывает «В корзине: 1»', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductCard product={product} />);

    await user.click(screen.getByRole('button', { name: /в корзину/i }));

    expect(screen.getByText(/в корзине: 1/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('cart'))).toEqual([
      { productId: 1, name: 'Мёд гречишный', price: 3500, quantity: 1 },
    ]);
  });

  test('«Товар недели» — бейдж только у featured-карточки', () => {
    const { rerender } = renderWithProviders(<ProductCard product={product} featured />);
    expect(screen.getByText('Товар недели')).toBeInTheDocument();

    rerender(<CartProvider><ProductCard product={product} /></CartProvider>);
    expect(screen.queryByText('Товар недели')).not.toBeInTheDocument();
  });
});

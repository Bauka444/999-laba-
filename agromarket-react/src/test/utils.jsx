import { render } from '@testing-library/react';
import { CartProvider } from '../context/CartContext';

// Рендер с провайдером корзины (роутера в проекте нет, поэтому только CartProvider)
export function renderWithProviders(ui) {
  return render(<CartProvider>{ui}</CartProvider>);
}

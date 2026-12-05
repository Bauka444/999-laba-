// MSW: «подставной сервер» для компонентных тестов. Перехватывает настоящие fetch-запросы,
// поэтому тест проверяет и адрес, и тело запроса, и реакцию интерфейса на ответ
import { beforeAll, afterEach, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';

// Успешные ответы по умолчанию; ошибки (400, 403, 409) подменяются в тесте через server.use(...)
export const handlers = [
  http.get('*/api/products', () => HttpResponse.json([])),
  http.get('*/api/purchases/my', () => HttpResponse.json([])),
  http.get('*/api/purchases/incoming', () => HttpResponse.json([])),
];

export const server = setupServer(...handlers);

// Вызывается в начале файла теста: включает сервер на время файла
export function useMswServer() {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));   // запрос без обработчика → ошибка теста
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}

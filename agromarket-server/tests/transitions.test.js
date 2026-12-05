// Обычный unit-тест: без сервера и базы
import { describe, it, expect } from 'vitest';
import { canTransition, TRANSITIONS } from '../transitions.js';

describe('canTransition', () => {
  it('разрешает шаги конвейера вперёд', () => {
    expect(canTransition('new', 'confirmed')).toBe(true);
    expect(canTransition('confirmed', 'shipped')).toBe(true);
  });

  it('запрещает назад, через ступеньку и из конечных статусов', () => {
    expect(canTransition('shipped', 'new')).toBe(false);
    expect(canTransition('confirmed', 'new')).toBe(false);
    expect(canTransition('new', 'shipped')).toBe(false);
    expect(canTransition('cancelled', 'confirmed')).toBe(false);
  });

  it('неизвестный статус — нельзя', () => {
    expect(canTransition('wat', 'confirmed')).toBe(false);
    expect(TRANSITIONS.shipped).toEqual([]);
  });
});

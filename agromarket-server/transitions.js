// transitions.js — какие переходы статуса заказа разрешены администратору.
// new → confirmed → shipped; назад и «через ступеньку» нельзя.
// Отмена (new → cancelled) — отдельный маршрут покупателя, поэтому здесь её нет.
export const TRANSITIONS = {
  new: ['confirmed'],
  confirmed: ['shipped'],
  shipped: [],
  cancelled: [],
};

export const canTransition = (from, to) => (TRANSITIONS[from] ?? []).includes(to);

-- 014_purchase_status_history.sql — история смены статусов заказа (ЛР14, фича «Статусы заказа»).
-- Совместима назад: только добавляет таблицу. Можно запускать повторно.
BEGIN;

CREATE TABLE IF NOT EXISTS purchase_status_history (
    id          serial PRIMARY KEY,
    purchase_id integer NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    from_status text,
    -- CHECK: в историю не попадёт несуществующий статус, даже в обход API
    to_status   text NOT NULL CHECK (to_status IN ('new', 'confirmed', 'shipped', 'cancelled')),
    changed_by  integer NOT NULL REFERENCES users(id),
    changed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS purchase_status_history_purchase_idx
    ON purchase_status_history (purchase_id, changed_at);

COMMIT;

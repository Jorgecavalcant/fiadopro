ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_customers_owner_active_not_deleted
  ON customers (owner_user_id, created_at)
  WHERE is_active = TRUE AND deleted_at IS NULL;

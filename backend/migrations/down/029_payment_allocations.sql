-- Reversão descarta os vínculos criados após a migration; faça backup antes.
DROP TRIGGER IF EXISTS guard_allocated_debt_trigger ON transactions;
DROP FUNCTION IF EXISTS guard_allocated_debt();
DROP INDEX IF EXISTS transactions_owner_occurred_id_idx;
DROP TABLE IF EXISTS payment_allocations;
ALTER TABLE transactions DROP COLUMN IF EXISTS selected_debt_ids;

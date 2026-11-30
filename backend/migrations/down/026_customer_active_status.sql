-- Rollback explícito: remove o estado de atividade e o índice introduzidos no UP.
DROP INDEX IF EXISTS idx_customers_owner_active_not_deleted;
ALTER TABLE customers DROP COLUMN IF EXISTS is_active;

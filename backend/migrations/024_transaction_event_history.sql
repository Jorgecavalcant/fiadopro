-- Trilha completa de aprovação dos lançamentos.
-- A migração preserva todas as linhas existentes e pode ser executada novamente.
DO $$
DECLARE
  cname text;
BEGIN
  IF to_regclass('public.transaction_events') IS NULL THEN
    RETURN;
  END IF;

  -- Recria somente a constraint da ação para incluir valores já emitidos.
  FOR cname IN
    SELECT conname
      FROM pg_constraint
     WHERE conrelid = 'public.transaction_events'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%action%'
  LOOP
    EXECUTE format('ALTER TABLE transaction_events DROP CONSTRAINT %I', cname);
  END LOOP;

  ALTER TABLE transaction_events
    ADD CONSTRAINT transaction_events_action_check
    CHECK (action IN ('CREATED', 'APPROVED', 'REJECTED', 'RESENT', 'CANCELLED'));
END $$;

CREATE INDEX IF NOT EXISTS idx_tx_events_history
  ON transaction_events (transaction_id, created_at, id);

-- Exclusão pela interface passa a ser lógica para não apagar a trilha em cascata.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_active_owner
  ON transactions (owner_user_id) WHERE deleted_at IS NULL;

-- Registra somente a criação quando autor e data confiáveis estão na linha.
-- Decisões antigas não são inferidas pelo status final.
INSERT INTO transaction_events (transaction_id, actor_user_id, action, note, created_at)
SELECT t.id, t.created_by_user_id, 'CREATED', NULL, t.created_at
  FROM transactions t
 WHERE t.created_by_user_id IS NOT NULL
   AND t.created_at IS NOT NULL
   AND NOT EXISTS (
     SELECT 1
       FROM transaction_events e
      WHERE e.transaction_id = t.id
        AND e.action = 'CREATED'
   );

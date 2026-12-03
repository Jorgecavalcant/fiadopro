-- Vínculos adicionais, sem alterar ou substituir os pagamentos históricos.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS selected_debt_ids uuid[];
CREATE TABLE IF NOT EXISTS payment_allocations (
  payment_id uuid NOT NULL REFERENCES transactions(id),
  debt_id uuid NOT NULL REFERENCES transactions(id),
  amount numeric(15,2) NOT NULL CHECK (amount > 0),
  PRIMARY KEY (payment_id, debt_id),
  CHECK (payment_id <> debt_id)
);
CREATE INDEX IF NOT EXISTS payment_allocations_debt_id_idx ON payment_allocations(debt_id);
CREATE INDEX IF NOT EXISTS transactions_owner_occurred_id_idx ON transactions(owner_user_id, occurred_at DESC, id DESC);

-- Uma dívida não pode perder o saldo já reservado por pagamentos ativos.
-- A trava também serializa alterações concorrentes com a criação de vínculos.
CREATE OR REPLACE FUNCTION guard_allocated_debt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.type = 'DEBT' AND (NEW.type <> 'DEBT' OR NEW.amount < OLD.amount OR NEW.deleted_at IS NOT NULL OR NEW.status NOT IN ('CONFIRMED', 'PENDING')) THEN
    PERFORM id FROM customers WHERE id = OLD.customer_id FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM payment_allocations a JOIN transactions p ON p.id = a.payment_id
      WHERE a.debt_id = OLD.id AND p.status IN ('CONFIRMED', 'PENDING') AND p.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'A dívida tem pagamentos vinculados ativos' USING ERRCODE = '23514', CONSTRAINT = 'debt_has_allocations';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_allocated_debt_trigger ON transactions;
CREATE TRIGGER guard_allocated_debt_trigger BEFORE UPDATE OF type, amount, status, deleted_at ON transactions
FOR EACH ROW EXECUTE FUNCTION guard_allocated_debt();

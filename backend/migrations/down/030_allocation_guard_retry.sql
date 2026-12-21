-- Restaura o comportamento da migration 029.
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

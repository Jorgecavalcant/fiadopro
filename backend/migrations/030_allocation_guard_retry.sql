-- O trigger de linha é chamado após a trava da transação. Não aguardar pela
-- trava do cliente evita inverter a ordem usada pelos caminhos da aplicação.
CREATE OR REPLACE FUNCTION guard_allocated_debt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.type = 'DEBT' AND (NEW.type <> 'DEBT' OR NEW.amount < OLD.amount OR NEW.deleted_at IS NOT NULL OR NEW.status NOT IN ('CONFIRMED', 'PENDING')) THEN
    BEGIN
      PERFORM id FROM customers WHERE id = OLD.customer_id FOR UPDATE NOWAIT;
    EXCEPTION WHEN lock_not_available THEN
      RAISE EXCEPTION 'Operação concorrente; tente novamente' USING ERRCODE = '40001';
    END;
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

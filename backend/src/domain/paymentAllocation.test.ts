import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { allocateSelectedDebts } from './paymentAllocation.js';

const owner = '11111111-1111-4111-8111-111111111111';
const customer = '22222222-2222-4222-8222-222222222222';
const first = '33333333-3333-4333-8333-333333333333';
const second = '44444444-4444-4444-8444-444444444444';

async function fixture() {
  const db = await PGlite.create();
  await db.exec(`CREATE TABLE customers (id uuid PRIMARY KEY, owner_user_id uuid, deleted_at timestamptz);
    CREATE TABLE transactions (id uuid PRIMARY KEY, customer_id uuid, owner_user_id uuid, type text, status text, amount numeric, due_date timestamptz, occurred_at timestamptz, deleted_at timestamptz, installment_number int, installment_group_id uuid, applies_to_transaction_id uuid);
    INSERT INTO customers VALUES ('${customer}', '${owner}', NULL);
    INSERT INTO transactions (id, customer_id, owner_user_id, type, status, amount, due_date, occurred_at) VALUES
      ('${first}', '${customer}', '${owner}', 'DEBT', 'CONFIRMED', 100, '2026-01-01', '2025-12-01'),
      ('${second}', '${customer}', '${owner}', 'DEBT', 'CONFIRMED', 80, '2026-02-01', '2025-12-01');`);
  await db.exec(readFileSync(new URL('../../migrations/029_payment_allocations.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../../migrations/030_allocation_guard_retry.sql', import.meta.url), 'utf8'));
  const query = async (sql: string, params: unknown[]) => ({ rows: (await db.query(sql, params)).rows as Record<string, unknown>[] });
  return { db, query };
}

describe('baixa vinculada', () => {
  it('aloca em centavos pelo vencimento, inclusive parcial e sobra', async () => {
    const { db, query } = await fixture();
    try {
      expect(await allocateSelectedDebts(query, customer, owner, [second, first], 120.25)).toEqual([{ debtId: first, amount: 100 }, { debtId: second, amount: 20.25 }]);
      expect(await allocateSelectedDebts(query, customer, owner, [first, second], 180)).toEqual([{ debtId: first, amount: 100 }, { debtId: second, amount: 80 }]);
      expect(await allocateSelectedDebts(query, customer, owner, [first, second], 200)).toEqual([{ debtId: first, amount: 100 }, { debtId: second, amount: 80 }]);
    } finally { await db.close(); }
  });
  it('nega duplicados, outro dono e lançamento já quitado', async () => {
    const { db, query } = await fixture();
    try {
      await expect(allocateSelectedDebts(query, customer, owner, [first, first], 10)).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
      await expect(allocateSelectedDebts(query, customer, second, [first], 10)).rejects.toMatchObject({ code: 'CUSTOMER_NOT_FOUND' });
      await db.exec(`INSERT INTO transactions (id, customer_id, owner_user_id, type, status, amount) VALUES ('55555555-5555-4555-8555-555555555555', '${customer}', '${owner}', 'PAYMENT', 'CONFIRMED', 100);
        INSERT INTO payment_allocations VALUES ('55555555-5555-4555-8555-555555555555', '${first}', 100);`);
      await expect(allocateSelectedDebts(query, customer, owner, [first], 10)).rejects.toMatchObject({ code: 'INSTALLMENT_ALREADY_PAID' });
    } finally { await db.close(); }
  });
  it('impede reduzir ou cancelar dívida com pagamento vinculado ativo', async () => {
    const { db } = await fixture();
    try {
      await db.exec(readFileSync(new URL('../../migrations/029_payment_allocations.sql', import.meta.url), 'utf8'));
      await db.exec(`INSERT INTO transactions (id, customer_id, owner_user_id, type, status, amount) VALUES ('55555555-5555-4555-8555-555555555555', '${customer}', '${owner}', 'PAYMENT', 'CONFIRMED', 100);
        INSERT INTO payment_allocations VALUES ('55555555-5555-4555-8555-555555555555', '${first}', 100);`);
      await expect(db.query('UPDATE transactions SET deleted_at = now() WHERE id = $1', [first])).rejects.toMatchObject({ constraint: 'debt_has_allocations' });
    } finally { await db.close(); }
  });
  it('permite reaplicar e reverter a migration em banco isolado', async () => {
    const { db } = await fixture();
    try {
      const up = readFileSync(new URL('../../migrations/029_payment_allocations.sql', import.meta.url), 'utf8');
      const down = readFileSync(new URL('../../migrations/down/029_payment_allocations.sql', import.meta.url), 'utf8');
      await db.exec(up);
      await db.exec(down);
      expect((await db.query<{ name: string | null }>("SELECT to_regclass('payment_allocations')::text AS name")).rows[0].name).toBeNull();
      await db.exec(up);
    } finally { await db.close(); }
  });
});

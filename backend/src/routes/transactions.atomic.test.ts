import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const state = vi.hoisted(() => ({ db: null as PGlite | null, clientQueries: [] as string[], clientReleases: 0 }));
vi.mock('../config/database.js', () => ({
  query: (...args: [string, unknown[]?]) => state.db!.query(...args),
  getClient: async () => ({
    query: (...args: [string, unknown[]?]) => {
      state.clientQueries.push(args[0]);
      return state.db!.query(...args);
    },
    release: () => { state.clientReleases += 1; },
  }),
}));

import router from './transactions.js';

const OWNER = '11111111-1111-4111-8111-111111111111';
const LINKED = '22222222-2222-4222-8222-222222222222';
const CUSTOMER = '33333333-3333-4333-8333-333333333333';
const PAYMENT = '44444444-4444-4444-8444-444444444444';
const DEBT = '55555555-5555-4555-8555-555555555555';
const GROUP = '66666666-6666-4666-8666-666666666666';

function handler(method: 'post' | 'patch' | 'delete', path: string): any {
  const layer = (router as any).stack.find((entry: any) => entry.route?.path === path && entry.route.methods[method]);
  if (!layer) throw new Error(`Rota não encontrada: ${method.toUpperCase()} ${path}`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function response() {
  const res: any = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

describe('transactions — atomicidade com PostgreSQL local (PGlite)', () => {
  let db: PGlite;

  beforeEach(async () => {
    db = await PGlite.create();
    state.db = db;
    state.clientQueries = [];
    state.clientReleases = 0;
    await db.exec(`
      CREATE FUNCTION uuid_generate_v4() RETURNS uuid LANGUAGE sql VOLATILE AS $$ SELECT gen_random_uuid() $$;
      CREATE TABLE users (id uuid PRIMARY KEY, deleted_at timestamptz, purge_completed_at timestamptz);
      CREATE TABLE customers (
        id uuid PRIMARY KEY, owner_user_id uuid NOT NULL, linked_user_id uuid, is_active boolean DEFAULT true,
        deleted_at timestamptz
      );
      CREATE TABLE transactions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), customer_id uuid NOT NULL, owner_user_id uuid NOT NULL,
        created_by_user_id uuid NOT NULL, type text NOT NULL, status text NOT NULL, amount numeric NOT NULL,
        description text NOT NULL DEFAULT '', occurred_at timestamptz NOT NULL DEFAULT now(), due_date timestamptz,
        payment_method text, attachment jsonb, installment_number integer, total_installments integer,
        installment_group_id uuid, interest_rate numeric, applies_to_transaction_id uuid, event_id uuid,
        selected_debt_ids uuid[], created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
      );
      CREATE TABLE transaction_events (
        id bigserial PRIMARY KEY, transaction_id uuid NOT NULL REFERENCES transactions(id),
        actor_user_id uuid NOT NULL, action text NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE payment_allocations (payment_id uuid NOT NULL, debt_id uuid NOT NULL, amount numeric NOT NULL);
      INSERT INTO users (id) VALUES ('${OWNER}'), ('${LINKED}');
      INSERT INTO customers (id, owner_user_id, linked_user_id) VALUES ('${CUSTOMER}', '${OWNER}', '${LINKED}');
    `);
  });

  afterEach(async () => {
    state.db = null;
    await db.close();
  });

  async function seedDebt(groupId: string | null = null) {
    await db.query(
      `INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description, installment_group_id)
       VALUES ($1, $2, $3, $3, 'DEBT', 'CONFIRMED', 100, 'dívida de teste', $4)`,
      [DEBT, CUSTOMER, OWNER, groupId],
    );
  }

  async function failEventInsert() {
    await db.exec(`
      CREATE FUNCTION fail_transaction_event() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'falha de teste ao gravar evento'; END $$;
      CREATE TRIGGER fail_transaction_event BEFORE INSERT ON transaction_events
      FOR EACH ROW EXECUTE FUNCTION fail_transaction_event();
    `);
  }

  async function assertUnchanged() {
    const transactions = await db.query(
      `SELECT id, type, amount, status FROM transactions WHERE customer_id = $1 ORDER BY id`, [CUSTOMER],
    );
    const events = await db.query('SELECT transaction_id, action FROM transaction_events ORDER BY id');
    expect(transactions.rows).toEqual([
      { id: DEBT, type: 'DEBT', amount: '100', status: 'CONFIRMED' },
    ]);
    expect(events.rows).toEqual([]);
  }

  it('cria pagamento avulso e evento com sucesso', async () => {
    await seedDebt();
    const res = response();
    const next = vi.fn();
    await handler('post', '/')({ user: { sub: OWNER }, body: { id: PAYMENT, customer_id: CUSTOMER, type: 'PAYMENT', amount: 30, description: 'pagamento de teste' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(state.clientQueries).toContain('BEGIN');
    expect(state.clientQueries).toContain('COMMIT');
    expect(state.clientReleases).toBe(1);
    expect(res.status).toHaveBeenCalledWith(201);
    expect((await db.query('SELECT amount FROM transactions WHERE id = $1', [PAYMENT])).rows).toEqual([{ amount: '30' }]);
    expect((await db.query('SELECT action FROM transaction_events WHERE transaction_id = $1', [PAYMENT])).rows).toEqual([{ action: 'CREATED' }]);
  });

  it('desfaz pagamento avulso se falhar a escrita do evento', async () => {
    await seedDebt();
    await failEventInsert();
    const next = vi.fn();
    await handler('post', '/')({ user: { sub: OWNER }, body: { id: PAYMENT, customer_id: CUSTOMER, type: 'PAYMENT', amount: 30, description: 'pagamento de teste' } }, response(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(state.clientQueries).toContain('BEGIN');
    expect(state.clientQueries).toContain('ROLLBACK');
    expect(state.clientReleases).toBe(1);
    await assertUnchanged();
  });

  it('edita pagamento com sucesso e registra nova aprovação', async () => {
    await seedDebt();
    await db.query(
      `INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description)
       VALUES ($1, $2, $3, $3, 'PAYMENT', 'CONFIRMED', 10, 'anterior')`, [PAYMENT, CUSTOMER, OWNER],
    );
    const res = response();
    const next = vi.fn();
    await handler('patch', '/:id')({ params: { id: PAYMENT }, user: { sub: OWNER }, body: { amount: 20, description: 'atualizado' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(state.clientQueries).toContain('BEGIN');
    expect(state.clientQueries).toContain('COMMIT');
    expect(state.clientReleases).toBe(1);
    expect((await db.query('SELECT amount, description, status FROM transactions WHERE id = $1', [PAYMENT])).rows).toEqual([
      { amount: '20', description: 'atualizado', status: 'PENDING' },
    ]);
    expect((await db.query('SELECT action FROM transaction_events WHERE transaction_id = $1', [PAYMENT])).rows).toEqual([{ action: 'RESENT' }]);
  });

  it('desfaz edição se falhar a gravação do evento auxiliar', async () => {
    await seedDebt();
    await db.query(
      `INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description)
       VALUES ($1, $2, $3, $3, 'PAYMENT', 'CONFIRMED', 10, 'anterior')`, [PAYMENT, CUSTOMER, OWNER],
    );
    await db.query('UPDATE customers SET linked_user_id = $2 WHERE id = $1', [CUSTOMER, LINKED]);
    await failEventInsert();
    const next = vi.fn();
    await handler('patch', '/:id')({ params: { id: PAYMENT }, user: { sub: OWNER }, body: { amount: 20, description: 'atualizado' } }, response(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(state.clientQueries).toContain('BEGIN');
    expect(state.clientQueries).toContain('ROLLBACK');
    expect(state.clientReleases).toBe(1);
    const result = await db.query('SELECT amount, description, status FROM transactions WHERE id = $1', [PAYMENT]);
    expect(result.rows).toEqual([{ amount: '10', description: 'anterior', status: 'CONFIRMED' }]);
    expect((await db.query('SELECT * FROM transaction_events')).rows).toEqual([]);
  });

  it('registra quitação do grupo com sucesso', async () => {
    await seedDebt(GROUP);
    const res = response();
    const next = vi.fn();
    await handler('post', '/')({ user: { sub: OWNER }, body: { id: PAYMENT, customer_id: CUSTOMER, type: 'PAYMENT', amount: 100, description: 'quitação', installment_group_id: GROUP, isInstallmentSettlement: true } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(state.clientQueries).toContain('BEGIN');
    expect(state.clientQueries).toContain('COMMIT');
    expect(state.clientReleases).toBe(1);
    expect((await db.query('SELECT amount, installment_group_id FROM transactions WHERE id = $1', [PAYMENT])).rows).toEqual([{ amount: '100', installment_group_id: GROUP }]);
    expect((await db.query('SELECT action FROM transaction_events WHERE transaction_id = $1', [PAYMENT])).rows).toEqual([{ action: 'CREATED' }]);
  });

  it('desfaz quitação se falhar a escrita do evento', async () => {
    await seedDebt(GROUP);
    await failEventInsert();
    const next = vi.fn();
    await handler('post', '/')({ user: { sub: OWNER }, body: { id: PAYMENT, customer_id: CUSTOMER, type: 'PAYMENT', amount: 100, description: 'quitação', installment_group_id: GROUP, isInstallmentSettlement: true } }, response(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(state.clientQueries).toContain('BEGIN');
    expect(state.clientQueries).toContain('ROLLBACK');
    expect(state.clientReleases).toBe(1);
    await assertUnchanged();
  });

  it('bloqueia a exclusão do fiado enquanto houver pagamento vinculado ativo', async () => {
    await seedDebt();
    await db.query(
      `INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description, applies_to_transaction_id)
       VALUES ($1, $2, $3, $3, 'PAYMENT', 'CONFIRMED', 30, 'pagamento vinculado', $4)`,
      [PAYMENT, CUSTOMER, OWNER, DEBT],
    );
    const next = vi.fn();

    await handler('delete', '/:id')({ params: { id: DEBT }, user: { sub: OWNER } }, response(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 409, code: 'DEBT_HAS_LINKED_PAYMENTS' }));
    expect((await db.query('SELECT deleted_at FROM transactions WHERE id = $1', [DEBT])).rows).toEqual([{ deleted_at: null }]);
  });

  it('remove fiado sem pagamentos vinculados e preserva a trilha de auditoria', async () => {
    await seedDebt();
    const res = response();
    const next = vi.fn();

    await handler('delete', '/:id')({ params: { id: DEBT }, user: { sub: OWNER } }, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({ success: true });
    expect((await db.query('SELECT status, deleted_at FROM transactions WHERE id = $1', [DEBT])).rows[0]).toMatchObject({ status: 'CANCELLED' });
    expect((await db.query('SELECT action FROM transaction_events WHERE transaction_id = $1', [DEBT])).rows).toEqual([{ action: 'CANCELLED' }]);
  });
});

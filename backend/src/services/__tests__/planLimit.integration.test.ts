import './planLimitTestEnv.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer, Server } from 'http';
import type { AddressInfo } from 'net';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { errorHandler } from '../../middleware/errorHandler.js';
import pool, { query } from '../../config/database.js';
import { signToken } from '../../utils/jwt.js';
import customersRouter from '../../routes/customers.js';
import eventsRouter from '../../routes/events.js';
import transactionsRouter from '../../routes/transactions.js';
import inboxRouter from '../../routes/inbox.js';
import { confirmedBalanceExpr } from '../../domain/balance.js';
import syncRouter from '../../routes/sync.js';

if (process.env.DB_PORT !== '55434' || process.env.DB_NAME === 'fiado_pro') {
  throw new Error('Teste recusou o banco: só a porta 55434, nunca produção.');
}

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../../../migrations');
let pgServer: PGLiteSocketServer;
let db: PGlite;
let httpServer: Server;
let baseUrl: string;

function splitSql(source: string): string[] {
  const stripped = source.replace(/--.*$/gm, '');
  const parts: string[] = [];
  let buf = '';
  let dollar = false;
  for (let i = 0; i < stripped.length; i += 1) {
    if (stripped.startsWith('$$', i)) {
      dollar = !dollar;
      buf += '$$';
      i += 1;
      continue;
    }
    buf += stripped[i];
    if (!dollar && stripped[i] === ';') {
      if (buf.trim()) parts.push(buf.trim());
      buf = '';
    }
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

async function applyBilling() {
  const source = readFileSync(join(migrationsDir, '006_billing.sql'), 'utf8')
    .replace('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";', '')
    .replace(/uuid_generate_v4\(\)/g, 'gen_random_uuid()');
  for (const statement of splitSql(source)) await query(statement);
  for (const file of ['008_billing_cancel.sql', '013_plan_model.sql']) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    for (const statement of splitSql(sql)) await query(statement);
  }
}

async function createCustomersSchema() {
  await query(
    `CREATE FUNCTION uuid_generate_v4() RETURNS uuid AS $$ SELECT gen_random_uuid() $$ LANGUAGE sql`,
  );
  await query(
    `CREATE FUNCTION fn_norm_phone(p text) RETURNS text AS $$ SELECT regexp_replace(COALESCE(p, ''), '\\D', '', 'g') $$ LANGUAGE sql IMMUTABLE`,
  );
  await query(`
    CREATE TABLE users (
      registration_data JSONB,
      id UUID PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT,
      phone TEXT,
      phone_verified_at TIMESTAMPTZ,
      is_active BOOLEAN DEFAULT TRUE,
      role TEXT NOT NULL DEFAULT 'user',
      deleted_at TIMESTAMPTZ,
      purge_completed_at TIMESTAMPTZ
    )
  `);
  await query(`
    CREATE TABLE customers (
      registration_data JSONB,
      id UUID PRIMARY KEY,
      owner_user_id UUID NOT NULL REFERENCES users(id),
      linked_user_id UUID,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      pix_key TEXT,
      trusted BOOLEAN NOT NULL DEFAULT FALSE,
      overpayment_strategy TEXT NOT NULL DEFAULT 'RETURN',
      notes JSONB NOT NULL DEFAULT '[]',
      score INTEGER,
      deleted_at TIMESTAMPTZ,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS link_review_queue (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id UUID,
      owner_user_id UUID,
      email_user_id UUID,
      phone_user_id UUID,
      customer_email TEXT,
      customer_phone TEXT,
      reason TEXT NOT NULL DEFAULT 'email_phone_user_conflict',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ
    )
  `);
}

async function createTransactionsTable() {
  await query(`
    CREATE TABLE transactions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id UUID,
      owner_user_id UUID,
      created_by_user_id UUID,
      type TEXT,
      status TEXT,
      amount NUMERIC,
      description TEXT,
      occurred_at TIMESTAMPTZ DEFAULT NOW(),
      due_date TIMESTAMPTZ,
      payment_method TEXT,
      attachment JSONB,
      installment_number INT,
      total_installments INT,
      installment_group_id UUID,
      interest_rate NUMERIC,
      applies_to_transaction_id UUID,
      event_id UUID,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
      ,deleted_at TIMESTAMPTZ
    )
  `);
}

beforeAll(async () => {
  db = await PGlite.create();
  pgServer = new PGLiteSocketServer({ db, port: 55434, host: '127.0.0.1' });
  await pgServer.start();
  const where = await query(`SELECT current_database() AS name`);
  if (where.rows[0]?.name === 'fiado_pro') throw new Error('Banco de produção.');

  await createCustomersSchema();
  await createTransactionsTable();
  for (const statement of splitSql(readFileSync(join(migrationsDir, '029_payment_allocations.sql'), 'utf8'))) await query(statement);
  await applyBilling();
  await query(`CREATE TABLE bill_events (id UUID PRIMARY KEY, owner_user_id UUID NOT NULL REFERENCES users(id), name TEXT, event_date TIMESTAMPTZ, items JSONB, participants JSONB, is_completed BOOLEAN, owner_participating BOOLEAN, split_dirty BOOLEAN DEFAULT FALSE, deleted_at TIMESTAMPTZ, updated_at TIMESTAMPTZ DEFAULT NOW())`);
  await query(`CREATE TABLE transaction_events (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), transaction_id UUID NOT NULL, actor_user_id UUID NOT NULL, action TEXT NOT NULL, note TEXT, created_at TIMESTAMPTZ DEFAULT NOW())`);
  await query(`CREATE TABLE customer_invites (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), customer_id UUID NOT NULL, status TEXT NOT NULL DEFAULT 'pending')`);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/customers', customersRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/transactions', transactionsRouter);
  app.use('/api', inboxRouter);
  app.use('/api/sync', syncRouter);
  app.use(errorHandler);
  httpServer = createServer(app);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  if (httpServer) await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await pool.end();
  if (pgServer) await pgServer.stop();
  if (db) await db.close();
});

async function userOf(role: 'user' | 'admin' = 'user'): Promise<string> {
  const id = randomUUID();
  await query(
    `INSERT INTO users (id, email, full_name, role, is_active) VALUES ($1, $2, 'Pessoa de teste', $3, TRUE)`,
    [id, `${id}@example.test`, role],
  );
  return id;
}

function cookie(id: string) {
  return { Cookie: `fiado_token=${signToken({ sub: id, email: `${id}@example.test` })}` };
}

describe('limite de plano no servidor', () => {
  it('dívida, pagamento, devolução, abatimento e rateio têm saldo correto; exclusão lógica não trava a soma', async () => {
    const userId = await userOf();
    const customerId = randomUUID();
    await query(`INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1, $2, 'Cliente fictício', '')`, [customerId, userId]);
    const tx = async (type: string, amount: number) => query(
      `INSERT INTO transactions (customer_id, owner_user_id, created_by_user_id, type, status, amount)
       VALUES ($1, $2, $2, $3, 'CONFIRMED', $4)`, [customerId, userId, type, amount],
    );
    await tx('DEBT', 100);
    await tx('PAYMENT', 30);
    await tx('REFUND', 5);
    await tx('ABATIMENTO', 10);
    const eventId = randomUUID();
    await query(`INSERT INTO transactions (customer_id, owner_user_id, created_by_user_id, type, status, amount, event_id) VALUES ($1,$2,$2,'DEBT','CONFIRMED',20,$3)`, [customerId, userId, eventId]);
    const beforeDelete = await query(`SELECT ${confirmedBalanceExpr()} AS balance FROM transactions WHERE customer_id=$1`, [customerId]);
    expect(Number(beforeDelete.rows[0].balance)).toBe(85);
    await query(`UPDATE transactions SET deleted_at=NOW(), status='CANCELLED' WHERE customer_id=$1 AND type='DEBT' AND amount=100`, [customerId]);
    const afterDelete = await query(`SELECT ${confirmedBalanceExpr()} AS balance FROM transactions WHERE customer_id=$1`, [customerId]);
    expect(Number(afterDelete.rows[0].balance)).toBe(-15);
  });

  it('saldo canônico inclui pendentes, exclui estados inativos e agrega mais de 500 linhas', async () => {
    const userId = await userOf();
    const customerId = randomUUID();
    await query(`INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1, $2, 'Cliente fictício', '')`, [customerId, userId]);
    for (let index = 0; index < 600; index += 1) {
      const status = index % 4 === 0 ? 'PENDING' : 'CONFIRMED';
      await query(
        `INSERT INTO transactions (customer_id, owner_user_id, created_by_user_id, type, status, amount)
         VALUES ($1, $2, $2, 'DEBT', $3, 0.10)`,
        [customerId, userId, status],
      );
    }
    await query(
      `INSERT INTO transactions (customer_id, owner_user_id, created_by_user_id, type, status, amount)
       VALUES ($1,$2,$2,'DEBT','REJECTED',999),($1,$2,$2,'DEBT','CANCELLED',999)`,
      [customerId, userId],
    );
    await query(
      `INSERT INTO transactions (customer_id, owner_user_id, created_by_user_id, type, status, amount, deleted_at)
       VALUES ($1,$2,$2,'DEBT','CONFIRMED',999,NOW())`,
      [customerId, userId],
    );
    const aggregate = await query(
      `SELECT ${confirmedBalanceExpr()} AS balance FROM transactions WHERE customer_id=$1`,
      [customerId],
    );
    expect(Number(aggregate.rows[0].balance)).toBe(60);
  });
  it('baixa vinculada é atômica, parcial, idempotente e protegida por dono', async () => {
    const owner = await userOf();
    const stranger = await userOf();
    const customer = randomUUID();
    const debt1 = randomUUID();
    const debt2 = randomUUID();
    const payment = randomUUID();
    await query(`INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1,$2,'Cliente fictício','')`, [customer, owner]);
    await query(`INSERT INTO transactions (id,customer_id,owner_user_id,created_by_user_id,type,status,amount,due_date) VALUES ($1,$3,$4,$4,'DEBT','CONFIRMED',100,'2026-01-01'),($2,$3,$4,$4,'DEBT','CONFIRMED',80,'2026-02-01')`, [debt1, debt2, customer, owner]);
    const payload = { id: payment, customer_id: customer, type: 'PAYMENT', amount: 120, description: 'Teste', selected_debt_ids: [debt2, debt1] };
    const send = (user: string, body: object) => fetch(`${baseUrl}/api/transactions`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(user) }, body: JSON.stringify(body) });
    const response = await send(owner, payload);
    expect(response.status).toBe(201);
    const links = await query('SELECT debt_id, amount FROM payment_allocations WHERE payment_id=$1 ORDER BY amount DESC', [payment]);
    expect(links.rows.map((row) => [row.debt_id, Number(row.amount)])).toEqual([[debt1, 100], [debt2, 20]]);
    expect((await send(owner, payload)).status).toBe(200);
    expect((await send(stranger, { ...payload, id: randomUUID() })).status).toBe(404);
    const secondCustomer = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Outro fictício','')`, [secondCustomer, stranger]);
    expect((await send(stranger, { ...payload, id: randomUUID(), customer_id: secondCustomer })).status).toBe(400);
    expect((await send(owner, { ...payload, id: randomUUID(), selected_debt_ids: [debt1] })).status).toBe(409);
    const balance = await query(`SELECT ${confirmedBalanceExpr()} AS balance FROM transactions WHERE customer_id=$1`, [customer]);
    expect(Number(balance.rows[0].balance)).toBe(60);
  });

  it('confirma a sobra selecionada e mantém o saldo líquido correto', async () => {
    const owner = await userOf();
    const customer = randomUUID();
    const selected = randomUUID();
    const other = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Cliente fictício','')`, [customer, owner]);
    await query(`INSERT INTO transactions (id,customer_id,owner_user_id,created_by_user_id,type,status,amount) VALUES ($1,$3,$4,$4,'DEBT','CONFIRMED',100),($2,$3,$4,$4,'DEBT','CONFIRMED',100)`, [selected, other, customer, owner]);
    const payload = { id: randomUUID(), customer_id: customer, type: 'PAYMENT', amount: 120, description: 'Fictício', selected_debt_ids: [selected] };
    const send = (body: object) => fetch(`${baseUrl}/api/transactions`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(owner) }, body: JSON.stringify(body) });
    const denied = await send(payload);
    expect(denied.status).toBe(409);
    expect((await denied.json() as {error: {code: string}}).error.code).toBe('CREDIT_CONFIRMATION_REQUIRED');
    const accepted = await send({ ...payload, confirmCredit: true });
    expect(accepted.status).toBe(201);
    const result = await accepted.json() as { balance: string; transaction: { allocations: Array<{amount: number}> } };
    expect(Number(result.balance)).toBe(80);
    expect(result.transaction.allocations).toEqual([{ debtId: selected, amount: 100 }]);
  });

  it('exige confirmação da sobra na sincronização offline', async () => {
    const owner = await userOf();
    const customer = randomUUID();
    const debt = randomUUID();
    const other = randomUUID();
    const payment = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Cliente fictício','')`, [customer, owner]);
    await query(`INSERT INTO transactions (id,customer_id,owner_user_id,created_by_user_id,type,status,amount) VALUES ($1,$3,$4,$4,'DEBT','CONFIRMED',100),($2,$3,$4,$4,'DEBT','CONFIRMED',100)`, [debt, other, customer, owner]);
    const tx = { id: payment, customerId: customer, type: 'PAYMENT', amount: 120, timestamp: Date.now(), description: 'Offline', selectedDebtIds: [debt] };
    const send = (confirmed: boolean) => fetch(`${baseUrl}/api/sync/import`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(owner) }, body: JSON.stringify({ customers: [], transactions: [{ ...tx, confirmCredit: confirmed }] }) });
    const denied = await send(false);
    expect((await denied.json() as { creditConfirmationRequired: string[] }).creditConfirmationRequired).toContain(payment);
    expect((await query('SELECT id FROM transactions WHERE id=$1', [payment])).rows).toHaveLength(0);
    const accepted = await send(true);
    expect(accepted.status).toBe(200);
    expect((await query('SELECT amount FROM payment_allocations WHERE payment_id=$1', [payment])).rows.map((row) => Number(row.amount))).toEqual([100]);
  });

  it('sincroniza uma baixa offline sem criar pagamentos duplicados', async () => {
    const owner = await userOf();
    const customer = randomUUID();
    const debt = randomUUID();
    const payment = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Cliente fictício','')`, [customer, owner]);
    await query(`INSERT INTO transactions (id,customer_id,owner_user_id,created_by_user_id,type,status,amount) VALUES ($1,$2,$3,$3,'DEBT','CONFIRMED',100)`, [debt, customer, owner]);
    const payload = { customers: [], transactions: [{ id: payment, customerId: customer, type: 'PAYMENT', amount: 35, timestamp: Date.now(), description: 'Offline', selectedDebtIds: [debt] }] };
    const send = () => fetch(`${baseUrl}/api/sync/import`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(owner) }, body: JSON.stringify(payload) });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    const result = await query('SELECT amount FROM payment_allocations WHERE payment_id=$1', [payment]);
    expect(result.rows.map((row) => Number(row.amount))).toEqual([35]);
  });

  it('pagina todo o histórico sem perder lançamentos com a mesma data', async () => {
    const owner = await userOf();
    const customer = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Cliente fictício','')`, [customer, owner]);
    await query(`INSERT INTO transactions (id,customer_id,owner_user_id,created_by_user_id,type,status,amount,occurred_at)
      SELECT gen_random_uuid(),$1,$2,$2,'DEBT','CONFIRMED',1,'2026-01-01T12:00:00.123456Z' FROM generate_series(1,2005)`, [customer, owner]);
    const first = await fetch(`${baseUrl}/api/transactions`, { headers: cookie(owner) });
    const body = await first.json() as { transactions: Array<{ id: string }>; next_cursor: { time: string; id: string } };
    expect(body.transactions).toHaveLength(2000);
    const params = new URLSearchParams({ cursor_time: body.next_cursor.time, cursor_id: body.next_cursor.id });
    const second = await fetch(`${baseUrl}/api/transactions?${params}`, { headers: cookie(owner) });
    const next = await second.json() as { transactions: Array<{ id: string }>; next_cursor: unknown };
    expect(next.transactions).toHaveLength(5);
    expect(new Set([...body.transactions, ...next.transactions].map((tx) => tx.id)).size).toBe(2005);
    expect(next.next_cursor).toBeNull();
  });

  it('o 21º cliente no Free é recusado', async () => {
    const userId = await userOf();
    for (let n = 0; n < 20; n += 1) {
      await query(
        `INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1, $2, $3, $4)`,
        [randomUUID(), userId, `Cliente ${n}`, `1190000${String(n).padStart(4, '0')}`],
      );
    }
    const res = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cookie(userId) },
      body: JSON.stringify({ name: 'Cliente extra', phone: '11999990000' }),
    });
    const body = (await res.json()) as { error?: { code?: string } };
    expect(res.status).toBe(403);
    expect(body.error?.code).toBe('PLAN_LIMIT');
  });

  it('relatório de 7 meses no Free é recusado e 6 meses passa', async () => {
    const userId = await userOf();
    const tooWide = await fetch(`${baseUrl}/api/transactions?months=7`, {
      headers: cookie(userId),
    });
    const tooWideBody = (await tooWide.json()) as { error?: { code?: string } };
    expect(tooWide.status).toBe(403);
    expect(tooWideBody.error?.code).toBe('PLAN_LIMIT');

    const ok = await fetch(`${baseUrl}/api/transactions?months=6`, { headers: cookie(userId) });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { balances: unknown[] };
    expect(body.balances).toEqual([]);
  });

  it('quem está no Pro passa do vigésimo cliente', async () => {
    const userId = await userOf();
    await query(
      `INSERT INTO subscriptions (user_id, plan, status, current_period_end)
       VALUES ($1, 'PRO', 'active', NOW() + INTERVAL '10 days')`,
      [userId],
    );
    for (let n = 0; n < 20; n += 1) {
      await query(
        `INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1, $2, $3, $4)`,
        [randomUUID(), userId, `Cliente ${n}`, `1180000${String(n).padStart(4, '0')}`],
      );
    }
    const res = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cookie(userId) },
      body: JSON.stringify({ name: 'Cliente vinte e um', phone: '11888880000' }),
    });
    expect(res.status).toBe(201);
  });

  it('confirma dentro do limite, criando clientes novos e mantendo o evento e lançamentos juntos', async () => {
    const userId = await userOf();
    for (let n = 0; n < 18; n += 1) {
      await query(
        `INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1, $2, $3, '')`,
        [randomUUID(), userId, `Cliente ${n}`],
      );
    }
    const eventId = randomUUID();
    await query(
      `INSERT INTO bill_events (id, owner_user_id, name, event_date, items, participants, is_completed, owner_participating)
       VALUES ($1,$2,'Jantar',NOW(),'[]'::jsonb,'[]'::jsonb,FALSE,FALSE)`,
      [eventId, userId],
    );
    const firstCustomer = randomUUID();
    const secondCustomer = randomUUID();
    const firstTx = randomUUID();
    const secondTx = randomUUID();
    const res = await fetch(`${baseUrl}/api/customers/confirm-split`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cookie(userId) },
      body: JSON.stringify({ eventId, event: { id: eventId, name: 'Jantar', date: Date.now(), items: [], participants: [{ id: 'p1', name: 'Pessoa sem cadastro', itemIds: [] }, { id: 'p2', name: 'Outra pessoa', itemIds: [] }], isCompleted: true, ownerParticipating: false }, customers: [{ id: firstCustomer, name: 'Pessoa sem cadastro' }, { id: secondCustomer, name: 'Outra pessoa' }], creates: [{ id: firstTx, customerName: 'Pessoa sem cadastro', amount: 22, description: 'Jantar', dueDate: null }, { id: secondTx, customerName: 'Outra pessoa', amount: 18, description: 'Jantar', dueDate: null }], updates: [] }),
    });
    expect(res.status).toBe(200);
    const saved = await query(
      `SELECT name, registration_data FROM customers WHERE owner_user_id=$1 AND name IN ('Pessoa sem cadastro','Outra pessoa') ORDER BY name`,
      [userId],
    );
    expect(saved.rows).toHaveLength(2);
    expect(saved.rows.every((row) => row.registration_data == null)).toBe(true);
    const event = await query(`SELECT participants FROM bill_events WHERE id=$1`, [eventId]);
    expect(event.rows[0].participants).toHaveLength(2);
    const txs = await query(`SELECT COUNT(*)::int AS total FROM transactions WHERE event_id=$1`, [eventId]);
    expect(txs.rows[0].total).toBe(2);
  });

  it('reutiliza cliente existente por nome normalizado na divisão', async () => {
    const userId = await userOf();
    const customerId = randomUUID();
    await query(`INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1,$2,'José Silva','')`, [customerId, userId]);
    const eventId = randomUUID();
    await query(
      `INSERT INTO bill_events (id, owner_user_id, name, event_date, items, participants, is_completed, owner_participating)
       VALUES ($1,$2,'Jantar',NOW(),'[]'::jsonb,'[]'::jsonb,FALSE,FALSE)`,
      [eventId, userId],
    );
    const res = await fetch(`${baseUrl}/api/customers/split-participants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cookie(userId) },
      body: JSON.stringify({ names: ['JOSE SILVA'], eventId }),
    });
    const body = (await res.json()) as { customers?: Array<{ customer: { id: string } }> };
    expect(res.status).toBe(200);
    expect(body.customers?.[0].customer.id).toBe(customerId);
    const confirmed = await fetch(`${baseUrl}/api/customers/confirm-split`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) },
      body: JSON.stringify({ eventId, event: { id: eventId, name: 'Jantar', date: Date.now(), items: [], participants: [{ id: 'p1', name: 'José Silva', itemIds: [] }], isCompleted: true, ownerParticipating: false }, customers: [], creates: [{ id: randomUUID(), customerName: 'JOSE SILVA', amount: 15, description: 'Jantar', dueDate: null }], updates: [] }),
    });
    expect(confirmed.status).toBe(200);
    const saved = await query(`SELECT COUNT(*)::int AS total FROM customers WHERE owner_user_id=$1 AND name='José Silva'`, [userId]);
    expect(saved.rows[0].total).toBe(1);
    expect((await query(`SELECT COUNT(*)::int AS total FROM transactions WHERE event_id=$1`, [eventId])).rows[0].total).toBe(1);
    expect((await query(`SELECT status FROM transactions WHERE event_id=$1`, [eventId])).rows[0].status).toBe('CONFIRMED');
  });

  it('grava lançamento pendente quando o cliente já está vinculado', async () => {
    const userId = await userOf();
    const linkedUserId = await userOf();
    const customerId = randomUUID();
    const eventId = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,linked_user_id,name,phone) VALUES ($1,$2,$3,'Conta vinculada','')`, [customerId, userId, linkedUserId]);
    await query(`INSERT INTO bill_events (id,owner_user_id,name,event_date,items,participants,is_completed,owner_participating) VALUES ($1,$2,'Jantar',NOW(),'[]','[]',FALSE,FALSE)`, [eventId, userId]);
    const res = await fetch(`${baseUrl}/api/customers/confirm-split`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ eventId, event: { id: eventId, name: 'Jantar', date: Date.now(), items: [], participants: [{ id: 'p1', name: 'Conta vinculada', itemIds: [] }], isCompleted: true, ownerParticipating: false }, customers: [], creates: [{ id: randomUUID(), customerName: 'Conta vinculada', amount: 10, description: 'Jantar', dueDate: null }], updates: [] }) });
    expect(res.status).toBe(200);
    expect((await query(`SELECT status FROM transactions WHERE event_id=$1`, [eventId])).rows[0].status).toBe('PENDING');
  });

  it('reverte cliente inserido se uma gravação posterior do rateio falhar', async () => {
    const userId = await userOf();
    const eventId = randomUUID();
    const customerId = randomUUID();
    await query(`INSERT INTO bill_events (id,owner_user_id,name,event_date,items,participants,is_completed,owner_participating) VALUES ($1,$2,'Jantar',NOW(),'[]','[]',FALSE,FALSE)`, [eventId, userId]);
    const res = await fetch(`${baseUrl}/api/customers/confirm-split`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ eventId, event: { id: eventId, name: 'Jantar', date: Date.now(), items: [], participants: [{ id: 'p1', name: 'Cliente rollback', itemIds: [] }], isCompleted: true, ownerParticipating: false }, customers: [{ id: customerId, name: 'Cliente rollback' }], creates: [{ id: randomUUID(), customerName: 'Nome sem cliente resolvido', amount: 10, description: 'Jantar', dueDate: null }], updates: [] }) });
    expect(res.status).toBe(400);
    expect((await query(`SELECT COUNT(*)::int AS total FROM customers WHERE id=$1`, [customerId])).rows[0].total).toBe(0);
    expect((await query(`SELECT is_completed FROM bill_events WHERE id=$1`, [eventId])).rows[0].is_completed).toBe(false);
    expect((await query(`SELECT COUNT(*)::int AS total FROM transactions WHERE event_id=$1`, [eventId])).rows[0].total).toBe(0);
  });

  it('conta apenas clientes ativos e não apagados no cadastro manual', async () => {
    const userId = await userOf();
    for (let n = 0; n < 21; n += 1) await query(`INSERT INTO customers (id,owner_user_id,name,phone,is_active,deleted_at) VALUES ($1,$2,$3,'', $4, $5)`, [randomUUID(), userId, `C${n}`, n < 19, n === 20 ? new Date() : null]);
    const res = await fetch(`${baseUrl}/api/customers`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ name: 'Nova pessoa', phone: '11988887777' }) });
    expect(res.status).toBe(201);
  });

  it('bloqueia novos lançamentos para cliente inativo, também pela contraparte vinculada', async () => {
    const ownerId = await userOf();
    const linkedId = await userOf();
    const customerId = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,linked_user_id,name,phone,is_active) VALUES ($1,$2,$3,'Inativo','',FALSE)`, [customerId, ownerId, linkedId]);
    for (const actorId of [ownerId, linkedId]) {
      const res = await fetch(`${baseUrl}/api/transactions`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(actorId) }, body: JSON.stringify({ customer_id: customerId, type: actorId === ownerId ? 'DEBT' : 'PAYMENT', amount: 10, description: 'Teste inativo' }) });
      expect(res.status).toBe(409);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('INACTIVE_CUSTOMER');
    }
    expect((await query(`SELECT COUNT(*)::int AS total FROM transactions WHERE customer_id=$1`, [customerId])).rows[0].total).toBe(0);
  });

  it('importação aplica o teto aos clientes ativos não apagados', async () => {
    const userId = await userOf();
    for (let n = 0; n < 21; n += 1) await query(`INSERT INTO customers (id,owner_user_id,name,phone,is_active) VALUES ($1,$2,$3,'',$4)`, [randomUUID(), userId, `C${n}`, n < 20]);
    const newId = randomUUID();
    const res = await fetch(`${baseUrl}/api/sync/import`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ customers: [{ id: newId, name: 'Importado', phone: '' }], transactions: [] }) });
    expect(res.status).toBe(403);
    expect((await query(`SELECT COUNT(*)::int AS total FROM customers WHERE id=$1`, [newId])).rows[0].total).toBe(0);
  });

  it('inativar libera uma vaga e reativar sem vaga é recusado', async () => {
    const userId = await userOf();
    const linkedUser = await userOf();
    const ids: string[] = [];
    for (let n = 0; n < 20; n += 1) {
      const id = randomUUID(); ids.push(id);
      await query(`INSERT INTO customers (id,owner_user_id,linked_user_id,name,phone) VALUES ($1,$2,$3,$4,'')`, [id, userId, n === 0 ? linkedUser : null, `C${n}`]);
    }
    const historicalTx = randomUUID();
    await query(`INSERT INTO transactions (id,customer_id,owner_user_id,type,status,amount) VALUES ($1,$2,$3,'DEBT','CONFIRMED',25)`, [historicalTx, ids[0], userId]);
    const inactivate = await fetch(`${baseUrl}/api/customers/${ids[0]}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ isActive: false }) });
    expect(inactivate.status).toBe(200);
    expect((await query(`SELECT COUNT(*)::int AS total FROM transactions WHERE id=$1 AND customer_id=$2`, [historicalTx, ids[0]])).rows[0].total).toBe(1);
    const newCustomer = await fetch(`${baseUrl}/api/customers`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ name: 'Nova vaga', phone: '11777776666' }) });
    expect(newCustomer.status).toBe(201);
    const activate = await fetch(`${baseUrl}/api/customers/${ids[0]}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ isActive: true }) });
    expect(activate.status).toBe(403);
  });

  it('bloqueia exclusão de cliente vinculado e mantém exclusão lógica de cliente sem conta', async () => {
    const userId = await userOf();
    const linkedUser = await userOf();
    const linkedId = randomUUID();
    const acceptedInviteId = randomUUID();
    const plainId = randomUUID();
    await query(`INSERT INTO customers (id,owner_user_id,linked_user_id,name,phone) VALUES ($1,$2,$3,'Vinculado','')`, [linkedId, userId, linkedUser]);
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Convite aceito','')`, [acceptedInviteId, userId]);
    await query(`INSERT INTO customer_invites (customer_id,status) VALUES ($1,'used')`, [acceptedInviteId]);
    await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,'Local','')`, [plainId, userId]);
    const blocked = await fetch(`${baseUrl}/api/customers/${linkedId}`, { method: 'DELETE', headers: cookie(userId) });
    expect(blocked.status).toBe(409);
    const acceptedInviteBlocked = await fetch(`${baseUrl}/api/customers/${acceptedInviteId}`, { method: 'DELETE', headers: cookie(userId) });
    expect(acceptedInviteBlocked.status).toBe(409);
    expect((await query(`SELECT deleted_at FROM customers WHERE id=$1`, [linkedId])).rows[0].deleted_at).toBeNull();
    const allowed = await fetch(`${baseUrl}/api/customers/${plainId}`, { method: 'DELETE', headers: cookie(userId) });
    expect(allowed.status).toBe(200);
    expect((await query(`SELECT deleted_at IS NOT NULL AS deleted FROM customers WHERE id=$1`, [plainId])).rows[0].deleted).toBe(true);
  });

  it('confirma rateio acima do limite sem gravar clientes, evento ou lançamentos', async () => {
    const userId = await userOf();
    for (let n = 0; n < 20; n += 1) await query(`INSERT INTO customers (id,owner_user_id,name,phone) VALUES ($1,$2,$3,'')`, [randomUUID(), userId, `C${n}`]);
    const eventId = randomUUID();
    await query(`INSERT INTO bill_events (id,owner_user_id,name,event_date,items,participants,is_completed,owner_participating) VALUES ($1,$2,'Jantar',NOW(),'[]','[]',FALSE,FALSE)`, [eventId, userId]);
    const customerId = randomUUID();
    const res = await fetch(`${baseUrl}/api/customers/confirm-split`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cookie(userId) }, body: JSON.stringify({ eventId, event: { id: eventId, name: 'Jantar', date: Date.now(), items: [], participants: [{ id: 'p1', name: 'Cliente novo', itemIds: [] }], isCompleted: true, ownerParticipating: false }, customers: [{ id: customerId, name: 'Cliente novo' }], creates: [{ id: randomUUID(), customerName: 'Cliente novo', amount: 10, description: 'Jantar', dueDate: null }], updates: [] }) });
    expect(res.status).toBe(403);
    expect((await query(`SELECT COUNT(*)::int AS total FROM customers WHERE id=$1`, [customerId])).rows[0].total).toBe(0);
    expect((await query(`SELECT is_completed FROM bill_events WHERE id=$1`, [eventId])).rows[0].is_completed).toBe(false);
    expect((await query(`SELECT COUNT(*)::int AS total FROM transactions WHERE event_id=$1`, [eventId])).rows[0].total).toBe(0);
  });

  it('aplica a exceção do dono do evento somente quando ele participa', async () => {
    const userId = await userOf();
    const ownerIncludedId = randomUUID();
    const ownerExcludedId = randomUUID();
    const people = Array.from({ length: 21 }, (_, index) => ({ id: `p${index}`, name: `Pessoa ${index}`, itemIds: [], ...(index === 0 ? { isOwner: true } : {}) }));
    await query(`INSERT INTO bill_events (id,owner_user_id,name,event_date,items,participants,is_completed,owner_participating) VALUES ($1,$2,'Inclui dono',NOW(),'[]',$3::jsonb,FALSE,TRUE),($4,$2,'Sem dono',NOW(),'[]',$3::jsonb,FALSE,FALSE)`, [ownerIncludedId, userId, JSON.stringify(people), ownerExcludedId]);
    const headers = { 'Content-Type': 'application/json', ...cookie(userId) };
    const accepted = await fetch(`${baseUrl}/api/customers/split-participants`, { method: 'POST', headers, body: JSON.stringify({ eventId: ownerIncludedId, names: [] }) });
    const rejected = await fetch(`${baseUrl}/api/customers/split-participants`, { method: 'POST', headers, body: JSON.stringify({ eventId: ownerExcludedId, names: [] }) });
    expect(accepted.status).toBe(200);
    expect(rejected.status).toBe(403);
    const confirmId = randomUUID();
    await query(`INSERT INTO bill_events (id,owner_user_id,name,event_date,items,participants,is_completed,owner_participating) VALUES ($1,$2,'Confirma com anfitrião',NOW(),'[]','[]',FALSE,TRUE)`, [confirmId, userId]);
    const confirmBody = (id: string, ownerParticipating: boolean) => ({ eventId: id, event: { id, name: 'Confirmação', date: Date.now(), items: [], participants: people, isCompleted: true, ownerParticipating }, customers: [], creates: [], updates: [] });
    const confirmAccepted = await fetch(`${baseUrl}/api/customers/confirm-split`, { method: 'POST', headers, body: JSON.stringify(confirmBody(confirmId, true)) });
    expect(confirmAccepted.status).toBe(200);
    const rejectId = randomUUID();
    await query(`INSERT INTO bill_events (id,owner_user_id,name,event_date,items,participants,is_completed,owner_participating) VALUES ($1,$2,'Confirma sem anfitrião',NOW(),'[]','[]',FALSE,FALSE)`, [rejectId, userId]);
    const confirmRejected = await fetch(`${baseUrl}/api/customers/confirm-split`, { method: 'POST', headers, body: JSON.stringify(confirmBody(rejectId, false)) });
    expect(confirmRejected.status).toBe(403);
  });
});

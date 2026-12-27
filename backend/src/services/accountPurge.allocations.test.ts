import { describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const state = vi.hoisted(() => ({ db: null as PGlite | null }));
vi.mock('../config/database.js', () => ({
  query: (...args: [string, unknown[]?]) => state.db!.query(...args),
  getClient: async () => ({ query: (...args: [string, unknown[]?]) => state.db!.query(...args), release: () => {} }),
}));
import { purgeUserDataNow } from './accountPurge.js';

describe('purge com baixa vinculada', () => {
  it('remove vínculos antes dos lançamentos e preserva dados de outra conta', async () => {
    const db = await PGlite.create();
    state.db = db;
    try {
      await db.exec(`CREATE TABLE users (id text PRIMARY KEY, legal_hold boolean, purge_completed_at timestamptz, deleted_reason text, full_name text, email text, phone text, avatar_url text, google_id text, cpf text, registration_data text, pix_key text, pix_key_type text, pix_receiver_name text, pix_receiver_city text, password_hash text, login_retained boolean, is_active boolean);
        CREATE TABLE customers (id text PRIMARY KEY, owner_user_id text, linked_user_id text);
        CREATE TABLE debts (id text PRIMARY KEY, user_id text);
        CREATE TABLE payments (debt_id text REFERENCES debts(id));
        CREATE TABLE transactions (id text PRIMARY KEY, owner_user_id text);
        CREATE TABLE payment_allocations (payment_id text REFERENCES transactions(id), debt_id text REFERENCES transactions(id), amount numeric);
        CREATE TABLE ai_interactions (user_id text);
        INSERT INTO users(id) VALUES ('owner'), ('other');
        INSERT INTO customers VALUES ('customer', 'owner', NULL), ('other-customer', 'other', NULL);
        INSERT INTO transactions VALUES ('debt', 'owner'), ('payment', 'owner'), ('other-debt', 'other'), ('other-payment', 'other');
        INSERT INTO payment_allocations VALUES ('payment', 'debt', 10), ('other-payment', 'other-debt', 20);`);
      await purgeUserDataNow('owner');
      expect((await db.query('SELECT payment_id, debt_id FROM payment_allocations')).rows).toEqual([{ payment_id: 'other-payment', debt_id: 'other-debt' }]);
      expect((await db.query('SELECT id FROM transactions ORDER BY id')).rows).toEqual([{ id: 'other-debt' }, { id: 'other-payment' }]);
      expect((await db.query<{ done: boolean }>("SELECT purge_completed_at IS NOT NULL AS done FROM users WHERE id = 'owner'")).rows[0].done).toBe(true);
    } finally { state.db = null; await db.close(); }
  });
});

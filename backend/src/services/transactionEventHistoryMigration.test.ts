import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../migrations/024_transaction_event_history.sql',
);

describe('migration 024_transaction_event_history', () => {
  it('is idempotent, backfills only known creation data, and preserves prior decisions', async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        CREATE TABLE users (id uuid PRIMARY KEY);
        CREATE TABLE customers (id uuid PRIMARY KEY);
        CREATE TABLE transactions (
          id uuid PRIMARY KEY,
          owner_user_id uuid NOT NULL REFERENCES users(id),
          created_by_user_id uuid REFERENCES users(id),
          created_at timestamptz
        );
        CREATE TABLE transaction_events (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          transaction_id uuid NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
          actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          action text NOT NULL CONSTRAINT transaction_events_action_check CHECK (action IN ('CREATED','APPROVED','REJECTED','RESENT')),
          note text,
          created_at timestamptz NOT NULL DEFAULT NOW()
        );
        CREATE INDEX idx_tx_events_tx ON transaction_events(transaction_id);
        INSERT INTO users VALUES
          ('00000000-0000-4000-8000-000000000001'),
          ('00000000-0000-4000-8000-000000000002');
        INSERT INTO transactions (id, owner_user_id, created_by_user_id, created_at) VALUES
          ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '2026-11-01T10:00:00Z'),
          ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', NULL, '2026-11-02T10:00:00Z');
        INSERT INTO transaction_events (transaction_id, actor_user_id, action, note, created_at)
        VALUES ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000002', 'REJECTED', NULL, '2026-11-01T11:00:00Z');
      `);

      const migration = readFileSync(migrationPath, 'utf8');
      await db.exec(migration);
      await db.exec(migration);

      const events = await db.query<{
        action: string;
        actor_user_id: string;
        note: string | null;
        created_at: string;
      }>(
        `SELECT action, actor_user_id, note, created_at::text FROM transaction_events ORDER BY created_at`,
      );
      expect(events.rows).toHaveLength(2);
      expect(events.rows[0]).toMatchObject({
        action: 'CREATED',
        actor_user_id: '00000000-0000-4000-8000-000000000001',
        note: null,
      });
      expect(events.rows[1]).toMatchObject({
        action: 'REJECTED',
        actor_user_id: '00000000-0000-4000-8000-000000000002',
        note: null,
      });
      const decision = await db.query(
        `SELECT action FROM transaction_events WHERE transaction_id = '00000000-0000-4000-8000-000000000012'`,
      );
      expect(decision.rows).toHaveLength(0);
      await db.query(
        `INSERT INTO transaction_events (transaction_id, actor_user_id, action) VALUES ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'CANCELLED')`,
      );
    } finally {
      await db.close();
    }
  });
});

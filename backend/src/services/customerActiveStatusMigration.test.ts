import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

describe('migration 026_customer_active_status', () => {
  it('adds an active flag idempotently and preserves existing customers', async () => {
    const db = await PGlite.create();
    try {
      await db.exec(`CREATE TABLE customers (id uuid PRIMARY KEY, owner_user_id uuid NOT NULL, created_at timestamptz DEFAULT NOW(), deleted_at timestamptz)`);
      await db.exec(`INSERT INTO customers (id,owner_user_id) VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002')`);
      const migration = readFileSync(new URL('../../migrations/026_customer_active_status.sql', import.meta.url), 'utf8');
      await db.exec(migration);
      await db.exec(migration);
      const result = await db.query(`SELECT is_active FROM customers WHERE id='00000000-0000-4000-8000-000000000001'`);
      expect(result.rows).toEqual([{ is_active: true }]);
      expect(migration).not.toMatch(/\b(DROP|DELETE FROM|TRUNCATE)\b/i);
    } finally {
      await db.close();
    }
  });
});

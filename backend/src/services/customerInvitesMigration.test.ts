import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

describe('customer invite migration', () => {
  it('adds the invite table without deleting or rewriting existing customer links', () => {
    const migration = readFileSync(
      new URL('../../migrations/025_customer_invites.sql', import.meta.url),
      'utf8',
    );
    expect(migration).toMatch(/CREATE TABLE IF NOT EXISTS customer_invites/i);
    expect(migration).toMatch(/REFERENCES customers\(id\)/i);
    expect(migration).toMatch(/token_hash text NOT NULL UNIQUE/i);
    expect(migration).toMatch(/recipient_contact_digest text NOT NULL/i);
    expect(migration).not.toMatch(/\b(DROP|DELETE FROM|TRUNCATE|UPDATE customers)\b/i);
  });

  it('creates the table and leaves an existing customer link intact', async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        CREATE TABLE users (id uuid PRIMARY KEY);
        CREATE TABLE customers (
          id uuid PRIMARY KEY,
          owner_user_id uuid NOT NULL REFERENCES users(id),
          linked_user_id uuid REFERENCES users(id),
          deleted_at timestamptz
        );
        INSERT INTO users (id) VALUES
          ('00000000-0000-4000-8000-000000000001'),
          ('00000000-0000-4000-8000-000000000002');
        INSERT INTO customers (id, owner_user_id, linked_user_id)
        VALUES ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');
      `);
      await db.exec(
        readFileSync(new URL('../../migrations/025_customer_invites.sql', import.meta.url), 'utf8'),
      );
      const table = await db.query<{ name: string | null }>(
        `SELECT to_regclass('customer_invites') AS name`,
      );
      const link = await db.query<{ linked_user_id: string | null }>(
        `SELECT linked_user_id FROM customers WHERE id = '00000000-0000-4000-8000-000000000003'`,
      );
      expect(table.rows[0].name).toBe('customer_invites');
      expect(link.rows[0].linked_user_id).toBe('00000000-0000-4000-8000-000000000002');
    } finally {
      await db.close();
    }
  });
});

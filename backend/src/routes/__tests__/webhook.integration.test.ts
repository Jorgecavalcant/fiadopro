import './webhookTestEnv.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import { createServer, Server } from 'http';
import type { AddressInfo } from 'net';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import pool, { query } from '../../config/database.js';
import billingRouter, { stripeWebhookHandler } from '../billing.js';
import { verifyStripeEvent } from '../../services/stripe.js';

vi.mock('../../services/stripe.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/stripe.js')>();
  return {
    ...actual,
    stripeClient: () => ({ subscriptions: { retrieve: vi.fn() } }),
    verifyStripeEvent: vi.fn((payload: Buffer) => {
      const event = JSON.parse(payload.toString()) as { id: string };
      return {
        id: event.id,
        type: 'invoice.payment_failed',
        data: { object: { customer: 'cus_mock_default' } },
      };
    }),
  };
});

if (process.env.DB_PORT !== '55435' || process.env.DB_NAME === 'fiado_pro') {
  throw new Error('Teste recusou o banco: só a porta 55435.');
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

async function applyFile(filename: string, rewrite = false) {
  let source = readFileSync(join(migrationsDir, filename), 'utf8');
  if (rewrite) {
    source = source
      .replace('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";', '')
      .replace(/uuid_generate_v4\(\)/g, 'gen_random_uuid()');
  }
  for (const statement of splitSql(source)) await query(statement);
}

beforeAll(async () => {
  db = await PGlite.create();
  pgServer = new PGLiteSocketServer({ db, port: 55435, host: '127.0.0.1' });
  await pgServer.start();
  const where = await query(`SELECT current_database() AS name`);
  if (where.rows[0]?.name === 'fiado_pro') throw new Error('Banco de produção.');

  await query(`
    CREATE TABLE users (
      id UUID PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'user',
      is_active BOOLEAN DEFAULT TRUE,
      deleted_at TIMESTAMPTZ
    )
  `);
  await applyFile('006_billing.sql', true);
  await applyFile('008_billing_cancel.sql');
  await applyFile('013_plan_model.sql');
  await applyFile('014_billing_webhook_events.sql');
  await applyFile('025_stripe_billing.sql');

  const app = express();
  app.use('/api/billing/webhook/stripe', express.raw({ type: 'application/json' }));
  app.use(express.json());
  app.use('/api/billing', (req, res, next) => {
    if (req.path === '/webhook/stripe') return stripeWebhookHandler(req, res);
    return billingRouter(req, res, next);
  });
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

describe('webhook de cobrança', () => {
  it('não expõe mais uma rota de cobrança Asaas', async () => {
    const res = await fetch(`${baseUrl}/api/billing/webhook/asaas`, { method: 'POST' });
    expect(res.status).toBe(404);
  });

  it('valida o corpo bruto, persiste o evento e repete a chamada sem efeitos duplicados', async () => {
    const mockedVerify = vi.mocked(verifyStripeEvent);
    mockedVerify.mockReturnValue({
      id: 'evt_integration_fake',
      type: 'invoice.payment_failed',
      data: { object: { customer: 'cus_integration_fake' } },
    } as never);
    const payload = '{"id":"evt_integration_fake"}';
    const first = await fetch(`${baseUrl}/api/billing/webhook/stripe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': 'sig_fake' },
      body: payload,
    });
    expect(first.status).toBe(200);
    expect(mockedVerify).toHaveBeenLastCalledWith(Buffer.from(payload), 'sig_fake');
    const stored = await query(
      `SELECT event_id FROM billing_webhook_events WHERE provider = 'stripe' AND event_id = 'evt_integration_fake'`,
    );
    expect(stored.rows).toHaveLength(1);
    const second = await fetch(`${baseUrl}/api/billing/webhook/stripe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': 'sig_fake' },
      body: payload,
    });
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ duplicate: true });
    const once = await query(
      `SELECT event_id FROM billing_webhook_events WHERE provider = 'stripe' AND event_id = 'evt_integration_fake'`,
    );
    expect(once.rows).toHaveLength(1);
  });
});

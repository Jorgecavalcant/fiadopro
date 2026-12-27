import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  getClient: vi.fn(),
  clientQuery: vi.fn(),
  verifyIdToken: vi.fn(),
  invite: {
    id: 'invite-id',
    customer_id: 'customer-id',
    recipient_type: 'email',
    recipient_contact_digest: '',
    status: 'pending',
    expires_at: new Date(Date.now() + 86400000),
    recipient_summary: 'a***@e***',
  },
  insertedInviteParams: [] as unknown[],
}));

vi.mock('../config/database.js', () => ({
  query: mocks.query,
  getClient: mocks.getClient,
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    (req as express.Request & { user?: { sub: string; email: string } }).user = {
      sub: String(req.headers['x-test-inviter'] || 'test-inviter'),
      email: 'inviter@example.test',
    };
    next();
  },
}));
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = mocks.verifyIdToken;
  },
}));

import customerInvitesRouter, {
  publicCustomerInvitesRouter,
  digestInviteContact,
  hashInviteToken,
} from './customerInvites.js';
import { redactInvitePath } from '../utils/redactInvitePath.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  process.env.JWT_SECRET = 'fake-test-only-secret-0123456789';
  const app = express();
  app.use(express.json());
  app.use('/api/customer-invites', customerInvitesRouter);
  app.use('/api/public/invites', publicCustomerInvitesRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test server failed to start');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invite = {
    id: 'invite-id',
    customer_id: 'customer-id',
    recipient_type: 'email',
    recipient_contact_digest: digestInviteContact('email', 'person@example.test'),
    status: 'pending',
    expires_at: new Date(Date.now() + 86400000),
    recipient_summary: 'p***@e***',
  };
  mocks.insertedInviteParams = [];
  mocks.query.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM customers'))
      return {
        rows: [
          {
            id: 'customer-id',
            name: 'Pessoa Exemplo',
            email: 'person@example.test',
            phone: null,
            linked_user_id: null,
          },
        ],
      };
    if (sql.includes('FROM customer_invites'))
      return { rows: mocks.invite.status === 'revoked' ? [] : [{ ...mocks.invite }] };
    return { rows: [] };
  });
  mocks.clientQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
    if (sql.includes('INSERT INTO customer_invites')) mocks.insertedInviteParams = params ?? [];
    if (sql.includes('SELECT customer_id FROM customer_invites'))
      return { rows: [{ customer_id: mocks.invite.customer_id }] };
    if (sql.includes('FROM customers') && sql.includes('FOR UPDATE'))
      return {
        rows: [
          {
            id: mocks.invite.customer_id,
            email: 'person@example.test',
            phone: null,
            linked_user_id: mocks.invite.status === 'used' ? 'new-user-id' : null,
          },
        ],
      };
    if (sql.includes('FROM customer_invites') && sql.includes('FOR UPDATE'))
      return { rows: [{ ...mocks.invite }] };
    if (sql.includes('SELECT id FROM users')) return { rows: [] };
    if (sql.includes('INSERT INTO users'))
      return {
        rows: [{ id: 'new-user-id', email: 'person@example.test', full_name: 'Pessoa Exemplo' }],
      };
    if (sql.includes("UPDATE customer_invites SET status = 'used'")) {
      mocks.invite.status = 'used';
      return { rowCount: 1, rows: [] };
    }
    if (sql.includes('UPDATE customers SET linked_user_id')) return { rowCount: 1, rows: [] };
    return { rowCount: 1, rows: [] };
  });
  mocks.getClient.mockResolvedValue({ query: mocks.clientQuery, release: vi.fn() });
  mocks.verifyIdToken.mockResolvedValue({
    getPayload: () => ({
      email: 'person@example.test',
      email_verified: true,
      sub: 'google-user-id',
      name: 'Pessoa Exemplo',
    }),
  });
});

describe('customer invite API', () => {
  it('does not create phone invitations when ownership of the number cannot be verified', async () => {
    const response = await fetch(`${baseUrl}/api/customer-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-inviter': 'inviter-phone-rejected' },
      body: JSON.stringify({
        customerId: '00000000-0000-4000-8000-000000000001',
        recipientType: 'phone',
      }),
    });
    expect(response.status).toBe(400);
    expect(mocks.getClient).not.toHaveBeenCalled();
  });

  it('persists only the SHA-256 token hash when creating an invite', async () => {
    const response = await fetch(`${baseUrl}/api/customer-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-inviter': 'inviter-create' },
      body: JSON.stringify({
        customerId: '00000000-0000-4000-8000-000000000001',
        recipientType: 'email',
      }),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { link: string; expiresAt: string };
    const rawToken = body.link.split('/').at(-1)!;
    expect(rawToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(mocks.insertedInviteParams[5]).toBe(hashInviteToken(rawToken));
    expect(mocks.insertedInviteParams).not.toContain(rawToken);
    expect(mocks.insertedInviteParams[4]).toBe(digestInviteContact('email', 'person@example.test'));
    expect(mocks.insertedInviteParams).not.toContain('person@example.test');
    expect(body.expiresAt).toBeTruthy();
  });

  it.each([
    ['pending', 200, new Date(Date.now() + 60000)],
    ['pending', 410, new Date(Date.now() - 60000)],
    ['used', 409, new Date(Date.now() + 60000)],
    ['revoked', 400, new Date(Date.now() + 60000)],
  ])('returns public invite state %s as HTTP %i', async (status, expected, expiresAt) => {
    mocks.invite.status = status;
    mocks.invite.expires_at = expiresAt;
    const token = 'A'.repeat(43);
    const response = await fetch(`${baseUrl}/api/public/invites/${token}`);
    expect(response.status).toBe(expected);
  });

  it.each([
    ['revoked', new Date(Date.now() + 60000), 400],
    ['pending', new Date(Date.now() - 60000), 410],
    ['used', new Date(Date.now() + 60000), 409],
  ])(
    'returns consume status %s before asking for a Google credential',
    async (status, expiresAt, expected) => {
      mocks.invite.status = status;
      mocks.invite.expires_at = expiresAt;
      const response = await fetch(`${baseUrl}/api/public/invites/${'E'.repeat(43)}/consume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: 'fake-google-token-for-test', consent: true }),
      });
      expect(response.status).toBe(expected);
      expect(mocks.verifyIdToken).not.toHaveBeenCalled();
    },
  );

  it('consumes an invite once and rejects a second attempt', async () => {
    const token = 'B'.repeat(43);
    const url = `${baseUrl}/api/public/invites/${token}/consume`;
    const body = JSON.stringify({ idToken: 'fake-google-token-for-test', consent: true });
    const first = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const second = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    expect(first.status).toBe(201);
    expect(((await first.json()) as { linked: boolean }).linked).toBe(true);
    expect(second.status).toBe(409);
    expect(((await second.json()) as { error: { code: string } }).error.code).toBe(
      'INVITE_ALREADY_USED',
    );
    expect(
      mocks.clientQuery.mock.calls.some(([sql]) =>
        String(sql).includes("UPDATE customer_invites SET status = 'used'"),
      ),
    ).toBe(true);
  });

  it('returns already used when a concurrent request saw pending before waiting on the customer lock', async () => {
    let statusReads = 0;
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM customer_invites')) {
        statusReads += 1;
        return {
          rows: [{ ...mocks.invite, status: statusReads <= 2 ? 'pending' : mocks.invite.status }],
        };
      }
      return { rows: [] };
    });
    const token = 'F'.repeat(43);
    const url = `${baseUrl}/api/public/invites/${token}/consume`;
    const body = JSON.stringify({ idToken: 'fake-google-token-for-test', consent: true });
    const first = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const second = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(((await second.json()) as { error: { code: string } }).error.code).toBe(
      'INVITE_ALREADY_USED',
    );
  });

  it('returns a generic 400 for an invalid Google token without forwarding its error to logs', async () => {
    mocks.verifyIdToken.mockRejectedValueOnce(new Error('fake invalid Google credential'));
    const response = await fetch(`${baseUrl}/api/public/invites/${'G'.repeat(43)}/consume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: 'fake-google-token-for-test', consent: true }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVITE_INVALID', message: 'Este convite não é válido.' },
    });
  });

  it('uses the contact read under the customer lock when generating the invite digest', async () => {
    mocks.clientQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM customers') && sql.includes('FOR UPDATE'))
        return {
          rows: [
            {
              id: mocks.invite.customer_id,
              email: 'updated@example.test',
              phone: null,
              linked_user_id: null,
            },
          ],
        };
      if (sql.includes('INSERT INTO customer_invites')) mocks.insertedInviteParams = params ?? [];
      return { rowCount: 1, rows: [] };
    });
    const response = await fetch(`${baseUrl}/api/customer-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-inviter': 'inviter-locked-contact' },
      body: JSON.stringify({
        customerId: '00000000-0000-4000-8000-000000000001',
        recipientType: 'email',
      }),
    });
    expect(response.status).toBe(201);
    expect(mocks.insertedInviteParams[4]).toBe(
      digestInviteContact('email', 'updated@example.test'),
    );
  });

  it('returns the same public response when the verified email mismatches or already has an account', async () => {
    const token = 'D'.repeat(43);
    const url = `${baseUrl}/api/public/invites/${token}/consume`;
    const body = JSON.stringify({ idToken: 'fake-google-token-for-test', consent: true });
    mocks.verifyIdToken.mockResolvedValueOnce({
      getPayload: () => ({
        email: 'other@example.test',
        email_verified: true,
        sub: 'google-user-id',
      }),
    });
    const mismatch = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    mocks.verifyIdToken.mockResolvedValueOnce({
      getPayload: () => ({
        email: 'person@example.test',
        email_verified: true,
        sub: 'google-user-id',
      }),
    });
    mocks.clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM customer_invites') && sql.includes('FOR UPDATE'))
        return { rows: [{ ...mocks.invite }] };
      if (sql.includes('SELECT customer_id FROM customer_invites'))
        return { rows: [{ customer_id: mocks.invite.customer_id }] };
      if (sql.includes('FROM customers') && sql.includes('FOR UPDATE'))
        return {
          rows: [
            {
              id: mocks.invite.customer_id,
              email: 'person@example.test',
              phone: null,
              linked_user_id: null,
            },
          ],
        };
      if (sql.includes('SELECT id FROM users')) return { rows: [{ id: 'already-existing-user' }] };
      return { rowCount: 1, rows: [] };
    });
    const existing = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    expect(mismatch.status).toBe(409);
    expect(existing.status).toBe(409);
    expect(await mismatch.json()).toEqual(await existing.json());
  });

  it('limits invite creation by inviter account', async () => {
    const results: number[] = [];
    for (let index = 0; index < 6; index++) {
      const response = await fetch(`${baseUrl}/api/customer-invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-inviter': 'inviter-rate-test' },
        body: JSON.stringify({
          customerId: '00000000-0000-4000-8000-000000000001',
          recipientType: 'email',
        }),
      });
      results.push(response.status);
    }
    expect(results.slice(0, 5)).toEqual([201, 201, 201, 201, 201]);
    expect(results[5]).toBe(429);
  });

  it('redacts invite tokens before request paths are logged', () => {
    const token = 'C'.repeat(43);
    const loggedPath = redactInvitePath(`/api/public/invites/${token}/consume`);
    expect(loggedPath).toBe('/api/public/invites/[redacted]/consume');
    expect(loggedPath).not.toContain(token);
  });
});

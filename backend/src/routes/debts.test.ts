import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'net';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer, type Server } from 'http';
import { signToken } from '../utils/jwt.js';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler.js';

const { queryMock, transactionMock, transactionSqlMock, closedMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
  transactionMock: vi.fn(),
  transactionSqlMock: vi.fn(),
  closedMock: vi.fn(),
}));
vi.mock('../config/database.js', () => ({ query: queryMock }));
vi.mock('../services/adminAudit.js', () => ({ withTransaction: transactionMock }));
vi.mock('../services/accountAccess.js', () => ({
  ACCOUNT_CLOSED_TX_MESSAGE: 'Conta fechada',
  partyAccountClosed: closedMock,
}));
import debtsRouter from './debts.js';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/debts', debtsRouter);
app.use(notFoundHandler);
app.use(errorHandler);
let server: Server;
let baseUrl = '';
const ownerId = '22222222-2222-2222-2222-222222222222';
const debtId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const token = signToken({ sub: ownerId, email: 'owner@example.com' });
const headers = { Cookie: `fiado_token=${token}`, 'Content-Type': 'application/json' };

beforeAll(async () => {
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  queryMock.mockReset().mockResolvedValue({ rows: [{ role: 'user' }] });
  transactionSqlMock.mockReset();
  transactionMock.mockReset().mockImplementation((work: (sql: typeof transactionSqlMock) => unknown) => work(transactionSqlMock));
  closedMock.mockReset().mockResolvedValue(false);
});

describe('rotas legadas de dívidas', () => {
  it('aplica PATCH somente se a dívida ainda pertencer ao usuário', async () => {
    queryMock.mockImplementation(async (sql: string) =>
      sql.includes('SELECT role FROM users') ? { rows: [{ role: 'user' }] } : { rows: [] },
    );

    const res = await fetch(`${baseUrl}/api/debts/${debtId}`, {
      method: 'PATCH', headers, body: JSON.stringify({ notes: 'Atualizado' }),
    });

    expect(res.status).toBe(404);
    const update = queryMock.mock.calls.find(([sql]) => String(sql).includes('UPDATE debts'));
    expect(update?.[0]).toContain('WHERE id = $1 AND user_id = $3');
    expect(update?.[1]).toEqual([debtId, 'Atualizado', ownerId]);
  });

  it('registra pagamento e altera saldo na mesma transação e preserva o formato da resposta', async () => {
    transactionSqlMock.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id, current_amount')) return { rows: [{ id: debtId, current_amount: '50' }] };
      if (sql.includes('INSERT INTO payments')) return { rows: [{ id: 'payment-id', amount: 20 }] };
      if (sql.includes('UPDATE debts')) return { rows: [{ id: debtId }] };
      return { rows: [] };
    });

    const res = await fetch(`${baseUrl}/api/debts/${debtId}/payments`, {
      method: 'POST', headers,
      body: JSON.stringify({ amount: 20, payment_date: '2026-12-01' }),
    });
    const body = await res.json() as { success: boolean; payment: { id: string }; remaining: number };

    expect(res.status).toBe(201);
    expect(body).toEqual({ success: true, payment: { id: 'payment-id', amount: 20 }, remaining: 30 });
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(transactionSqlMock.mock.calls.map(([sql]) => String(sql))).toEqual(
      expect.arrayContaining([expect.stringContaining('FOR UPDATE'), expect.stringContaining('INSERT INTO payments'), expect.stringContaining('UPDATE debts')]),
    );
    const writes = transactionSqlMock.mock.calls.filter(([sql]) => /^(INSERT INTO payments|UPDATE debts)/.test(String(sql).trim()));
    expect(writes).toHaveLength(2);
    expect(writes.every(([sql]) => String(sql).includes('user_id ='))).toBe(true);
    expect(writes[0][1]).toEqual([debtId, 20, '2026-12-01', null, null, ownerId]);
    expect(writes[1][1]).toEqual([30, 'active', debtId, ownerId]);
  });

  it('não inicia gravação para dívida de outro usuário', async () => {
    transactionSqlMock.mockResolvedValue({ rows: [] });

    const res = await fetch(`${baseUrl}/api/debts/${debtId}/payments`, {
      method: 'POST', headers,
      body: JSON.stringify({ amount: 20, payment_date: '2026-12-01' }),
    });

    expect(res.status).toBe(404);
    expect(transactionSqlMock).toHaveBeenCalledTimes(1);
    expect(transactionSqlMock.mock.calls[0][1]).toEqual([debtId, ownerId]);
  });
});

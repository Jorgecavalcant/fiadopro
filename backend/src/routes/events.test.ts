import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { AddressInfo } from 'net';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer, type Server } from 'http';
import { signToken } from '../utils/jwt.js';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler.js';

const { queryMock, getPlan } = vi.hoisted(() => ({ queryMock: vi.fn(), getPlan: vi.fn() }));
vi.mock('../config/database.js', () => ({ query: queryMock }));
vi.mock('../services/plans.js', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/plans.js')>()), getUserPlan: getPlan }));
import eventsRouter from './events.js';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/events', eventsRouter);
app.use(notFoundHandler);
app.use(errorHandler);
let server: Server;
let baseUrl = '';
const userA = '22222222-2222-2222-2222-222222222222';
const token = signToken({ sub: userA, email: 'a@example.com' });
const event = { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Teste', date: 1700000000000, items: [], participants: [], isCompleted: false, ownerParticipating: true };
beforeAll(async () => { server = createServer(app); await new Promise<void>((resolve) => server.listen(0, resolve)); baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });
beforeEach(() => { queryMock.mockReset(); getPlan.mockReset().mockResolvedValue('PRO'); });
const headers = { Cookie: `fiado_token=${token}`, 'Content-Type': 'application/json' };

describe('eventos', () => {
  it('filtra a lista pelo dono autenticado', async () => {
    queryMock.mockImplementation(async () => ({ rows: [{ role: 'user' }] }));
    const res = await fetch(`${baseUrl}/api/events`, { headers });
    expect(res.status).toBe(200);
    expect(queryMock.mock.calls[0][1]).toEqual([userA]);
  });
  it('retorna 404 quando PUT não encontra evento do dono', async () => {
    queryMock.mockImplementation(async (sql: string) => sql.includes('SELECT role FROM users') ? { rows: [{ role: 'user' }] } : { rows: [] });
    const res = await fetch(`${baseUrl}/api/events/${event.id}`, { method: 'PUT', headers, body: JSON.stringify(event) });
    expect(res.status).toBe(404);
    expect(queryMock.mock.calls.at(-1)?.[1]).toContain(userA);
  });
  it('aplica limite de eventos do plano Free', async () => {
    getPlan.mockResolvedValue('FREE');
    queryMock.mockImplementation(async (sql: string) => sql.includes('SELECT role FROM users') ? { rows: [{ role: 'user' }] } : sql.includes('SELECT id FROM bill_events') ? { rows: [] } : sql.includes('INSERT INTO bill_events') ? { rows: [], rowCount: 0 } : { rows: [{ total: 15 }] });
    const res = await fetch(`${baseUrl}/api/events`, { method: 'POST', headers, body: JSON.stringify(event) });
    const body = await res.json() as any;
    expect(res.status).toBe(403);
    expect(body.error.code).toBe('PLAN_LIMIT');
  });
  it('permite o anfitrião além dos 20 participantes Free e recusa o 21º participante', async () => {
    getPlan.mockResolvedValue('FREE');
    const allowed = { ...event, ownerParticipating: true, participants: [{ id: 'owner', name: 'Anfitrião', itemIds: [], isOwner: true }, ...Array.from({ length: 20 }, (_, index) => ({ id: `p${index}`, name: `Pessoa ${index}`, itemIds: [] }))] };
    queryMock.mockImplementation(async (sql: string) => sql.includes('SELECT role FROM users') ? { rows: [{ role: 'user' }] } : sql.includes('SELECT id FROM bill_events') ? { rows: [] } : sql.includes('INSERT INTO bill_events') ? { rows: [{ id: event.id }], rowCount: 1 } : { rows: [] });
    const pass = await fetch(`${baseUrl}/api/events`, { method: 'POST', headers, body: JSON.stringify(allowed) });
    expect(pass.status).toBe(201);
    const rejected = await fetch(`${baseUrl}/api/events`, { method: 'POST', headers, body: JSON.stringify({ ...allowed, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', participants: [...allowed.participants, { id: 'p20', name: 'Pessoa 20', itemIds: [] }] }) });
    expect(rejected.status).toBe(403);
  });
  it('não permite reduzir artificialmente o limite marcando todos como anfitrião', async () => {
    getPlan.mockResolvedValue('FREE');
    const forged = {
      ...event,
      ownerParticipating: true,
      participants: Array.from({ length: 21 }, (_, index) => ({ id: `p${index}`, name: `Pessoa ${index}`, itemIds: [], isOwner: true })),
    };
    queryMock.mockImplementation(async (sql: string) => sql.includes('SELECT role FROM users') ? { rows: [{ role: 'user' }] } : { rows: [] });
    const res = await fetch(`${baseUrl}/api/events`, { method: 'POST', headers, body: JSON.stringify(forged) });
    expect(res.status).toBe(403);
  });
  it('valida valores finitos e não negativos', async () => {
    queryMock.mockImplementation(async () => ({ rows: [{ role: 'user' }] }));
    const res = await fetch(`${baseUrl}/api/events`, { method: 'POST', headers, body: JSON.stringify({ ...event, items: [{ id: 'i', name: 'Item', price: -1 }] }) });
    expect(res.status).toBe(400);
    expect(queryMock.mock.calls.filter((call) => String(call[0]).includes('bill_events'))).toHaveLength(0);
  });
  it('importa idempotentemente e informa quantos entraram', async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT role FROM users')) return { rows: [{ role: 'user' }] };
      return queryMock.mock.calls.filter((call) => String(call[0]).includes('INSERT INTO bill_events')).length === 1
        ? { rowCount: 1, rows: [{ id: event.id }] }
        : { rowCount: 0, rows: [] };
    });
    const first = await fetch(`${baseUrl}/api/events/import`, { method: 'POST', headers, body: JSON.stringify({ events: [event] }) });
    const second = await fetch(`${baseUrl}/api/events/import`, { method: 'POST', headers, body: JSON.stringify({ events: [event] }) });
    expect((await first.json() as any).imported).toBe(1);
    expect((await second.json() as any).imported).toBe(0);
    const writes = queryMock.mock.calls.filter((call) => String(call[0]).includes('INSERT INTO bill_events'));
    expect(writes.every((call) => call[1][1] === userA)).toBe(true);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';

const queryMock = vi.fn();
vi.mock('../config/database.js', () => ({ query: (...args: unknown[]) => queryMock(...args) }));

import router from './inbox.js';

function getSentHandler(): (
  req: any,
  res: Response,
  next: (error?: unknown) => void,
) => Promise<void> {
  const layer = (router as any).stack.find((entry: any) => entry.route?.path === '/inbox/sent');
  if (!layer) throw new Error('GET /inbox/sent não encontrada');
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

describe('GET /inbox/sent', () => {
  beforeEach(() => queryMock.mockReset());

  it('returns only pending records authored by the authenticated owner', async () => {
    queryMock.mockResolvedValue({ rows: [{ id: 'tx-1', linked: true }], rowCount: 1 });
    const res: any = { json: vi.fn() };
    const next = vi.fn();
    await getSentHandler()({ user: { sub: 'owner-1' } }, res, next);
    expect(queryMock.mock.calls[0][1]).toEqual(['owner-1']);
    expect(queryMock.mock.calls[0][0]).toContain('t.created_by_user_id = $1');
    expect(queryMock.mock.calls[0][0]).toContain('c.owner_user_id = $1');
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      items: [{ id: 'tx-1', linked: true }],
      total: 1,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('does not disclose another user transactions', async () => {
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    const res: any = { json: vi.fn() };
    await getSentHandler()({ user: { sub: 'stranger-1' } }, res, vi.fn());
    expect(queryMock.mock.calls[0][1]).toEqual(['stranger-1']);
    expect(res.json).toHaveBeenCalledWith({ success: true, items: [], total: 0 });
  });
});

describe('notification read endpoints', () => {
  it('scopes reads and eligible notification checks to the authenticated user', async () => {
    const getRoute = (router as any).stack.find((entry: any) => entry.route?.path === '/notifications/reads' && entry.route.methods.get);
    const postRoute = (router as any).stack.find((entry: any) => entry.route?.path === '/notifications/reads' && entry.route.methods.post);
    const getHandler = getRoute.route.stack[getRoute.route.stack.length - 1].handle;
    const postHandler = postRoute.route.stack[postRoute.route.stack.length - 1].handle;
    queryMock.mockResolvedValueOnce({ rows: [{ notification_key: 'tx-a' }] });
    const getRes: any = { json: vi.fn() };
    await getHandler({ user: { sub: 'user-a' } }, getRes, vi.fn());
    expect(queryMock.mock.calls.at(-1)?.[1]).toEqual(['user-a']);

    queryMock.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] }).mockResolvedValueOnce({ rows: [{ notification_key: 'tx-a' }] });
    const postRes: any = { json: vi.fn() };
    await postHandler({ user: { sub: 'user-a' }, body: { key: 'tx-a' } }, postRes, vi.fn());
    expect(queryMock.mock.calls.at(-2)?.[1]).toEqual(['tx-a', 'user-a']);
    expect(queryMock.mock.calls.at(-1)?.[1]).toEqual(['user-a', 'tx-a']);
    expect(postRes.json).toHaveBeenCalledWith({ success: true, read: { notification_key: 'tx-a' } });
  });

  it('does not mark a notification that is not actionable by the authenticated user', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });
    const next = vi.fn();
    const route = (router as any).stack.find((entry: any) => entry.route?.path === '/notifications/reads' && entry.route.methods.post).route;
    await route.stack[route.stack.length - 1].handle(
      { user: { sub: 'user-b' }, body: { key: 'tx-private' } }, { json: vi.fn() }, next,
    );
    expect(queryMock.mock.calls.at(-1)?.[1]).toEqual(['tx-private', 'user-b']);
    expect(next.mock.calls[0][0].code).toBe('NOTIFICATION_NOT_FOUND');
  });

  it('allows the author to mark their linked customer reminder as read', async () => {
    const route = (router as any).stack.find((entry: any) => entry.route?.path === '/notifications/reads' && entry.route.methods.post).route;
    queryMock.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] }).mockResolvedValueOnce({ rows: [{ notification_key: 'tx-author' }] });
    await route.stack[route.stack.length - 1].handle(
      { user: { sub: 'owner-a' }, body: { key: 'tx-author' } }, { json: vi.fn() }, vi.fn(),
    );
    expect(queryMock.mock.calls.at(-2)?.[0]).toContain('t.created_by_user_id = $2');
    expect(queryMock.mock.calls.at(-1)?.[1]).toEqual(['owner-a', 'tx-author']);
  });
});

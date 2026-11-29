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

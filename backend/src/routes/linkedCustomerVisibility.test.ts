import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';

const queryMock = vi.fn();

vi.mock('../config/database.js', () => ({
  query: (...args: unknown[]) => queryMock(...args),
  getClient: async () => ({ query: (...args: unknown[]) => queryMock(...args), release: vi.fn() }),
}));

import customersRouter from './customers.js';

function getListHandler(): (req: any, res: Response, next: any) => Promise<unknown> {
  const layer = (customersRouter as any).stack.find(
    (entry: any) => entry.route?.path === '/' && entry.route.methods.get,
  );
  if (!layer) throw new Error('GET /customers nao encontrada');
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function routeHandler(method: 'patch' | 'delete', path: string): (req: any, res: Response, next: any) => Promise<unknown> {
  const layer = (customersRouter as any).stack.find(
    (entry: any) => entry.route?.path === path && entry.route.methods[method],
  );
  if (!layer) throw new Error(`${method.toUpperCase()} ${path} nao encontrada`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

describe('linked customer visibility', () => {
  beforeEach(() => queryMock.mockReset());

  it('returns linked relationships with counterpart access and hides owner-only notes', async () => {
    const linkedCustomer = { id: 'customer-1', is_counterpart: true, notes: [], trusted: false };
    queryMock.mockResolvedValueOnce({ rows: [linkedCustomer], rowCount: 1 });
    const response: Partial<Response> = { json: vi.fn() };

    await getListHandler()({ user: { sub: 'invitee-1' } }, response as Response, vi.fn());

    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('(c.owner_user_id = $1 OR c.linked_user_id = $1)');
    expect(sql).toContain("CASE WHEN c.owner_user_id = $1 THEN c.notes ELSE '[]'::jsonb END AS notes");
    expect(sql).toContain("FILTER (WHERE t.status IN ('CONFIRMED', 'PENDING') AND t.deleted_at IS NULL)");
    expect(sql).toContain('GROUP BY c.id');
    expect(sql).toContain('AS is_counterpart');
    expect(params).toEqual(['invitee-1']);
    expect(response.json).toHaveBeenCalledWith({
      success: true,
      customers: [linkedCustomer],
      total: 1,
    });
  });

  it('does not allow a linked counterpart to edit or delete the merchant customer', async () => {
    const id = '11111111-1111-1111-1111-111111111111';
    const res: Partial<Response> = { json: vi.fn() };
    const patchNext = vi.fn();
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await routeHandler('patch', '/:id')(
      { params: { id }, user: { sub: 'invitee-1' }, body: { name: 'Alterado' } },
      res as Response,
      patchNext,
    );
    expect(queryMock.mock.calls[0][0]).toContain('owner_user_id = $2');
    expect(patchNext.mock.calls[0][0].statusCode).toBe(404);

    queryMock.mockReset();
    const deleteNext = vi.fn();
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    await routeHandler('delete', '/:id')(
      { params: { id }, user: { sub: 'invitee-1' } },
      res as Response,
      deleteNext,
    );
    expect(queryMock.mock.calls[1][0]).toContain('owner_user_id = $2');
    expect(deleteNext.mock.calls[0][0].statusCode).toBe(404);
  });
});

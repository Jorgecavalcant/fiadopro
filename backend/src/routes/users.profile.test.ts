import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { AuthRequest } from '../middleware/auth.js';

const { mockQuery, mockRelink } = vi.hoisted(() => ({ mockQuery: vi.fn(), mockRelink: vi.fn() }));
vi.mock('../config/database.js', () => ({ query: mockQuery }));
vi.mock('../services/linking.js', () => ({ relinkCustomersForUser: mockRelink }));
vi.mock('../services/email.js', () => ({ sendAccountDeletionEmail: vi.fn() }));

import router from './users.js';

function patchHandler() {
  const layer = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: unknown }> } }> }).stack.find((entry) => entry.route?.path === '/me' && entry.route.methods.patch);
  if (!layer?.route) throw new Error('PATCH /me nao encontrada');
  return layer.route.stack.at(-1)!.handle as (req: AuthRequest, res: Response, next: (error?: unknown) => void) => Promise<void>;
}

function response() {
  const res: Partial<Response> & { body?: unknown; statusCode: number } = { statusCode: 200 };
  res.json = ((body: unknown) => { res.body = body; return res; }) as Response['json'];
  return res as Response & { body?: { user?: Record<string, unknown> }; statusCode: number };
}

describe('PATCH /api/users/me profile', () => {
  beforeEach(() => { mockQuery.mockReset(); mockRelink.mockReset(); });

  it('persists address and default interest together with personal and Pix data', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'u1', full_name: 'João', phone: '11912345678', address: 'Rua Nova', pix_key: 'joao@example.com', default_interest_rate: '4.5' }] });
    const req = { user: { sub: 'u1' }, body: { full_name: ' João ', phone: '11912345678', address: 'Rua Nova', pix_key: 'joao@example.com', default_interest_rate: 4.5 } } as unknown as AuthRequest;
    const res = response();
    const next = vi.fn();
    await patchHandler()(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(mockQuery.mock.calls[0][0]).toContain('address =');
    expect(mockQuery.mock.calls[0][0]).toContain('default_interest_rate =');
    expect(mockQuery.mock.calls[0][1]).toEqual(['u1', 'João', '11912345678', 'Rua Nova', 4.5, 'joao@example.com']);
    expect(res.body?.user).toMatchObject({ address: 'Rua Nova', default_interest_rate: '4.5' });
  });

  it('rejects rates outside the allowed range before updating', async () => {
    const next = vi.fn();
    await patchHandler()({ user: { sub: 'u1' }, body: { default_interest_rate: 20.1 } } as unknown as AuthRequest, response(), next);
    expect(mockQuery).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });

  it('rejects an invalid mobile DDD before updating', async () => {
    const next = vi.fn();
    await patchHandler()({ user: { sub: 'u1' }, body: { phone: '10912345678' } } as unknown as AuthRequest, response(), next);
    expect(mockQuery).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });

  it('aceita CPF vazio na Minha Conta e rejeita CPF inválido', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 'u1', full_name: 'João', registration_data: { personType: 'PF', cpf: '' } }],
    });
    const ok = response();
    const okNext = vi.fn();
    await patchHandler()(
      { user: { sub: 'u1' }, body: { registration_data: { personType: 'PF', cpf: '' } } } as unknown as AuthRequest,
      ok,
      okNext,
    );
    expect(okNext).not.toHaveBeenCalled();
    expect(mockQuery).toHaveBeenCalled();
    expect(ok.body?.user).toMatchObject({ registration_data: { personType: 'PF', cpf: '' } });

    const badNext = vi.fn();
    await patchHandler()(
      { user: { sub: 'u1' }, body: { registration_data: { personType: 'PF', cpf: '111.111.111-11' } } } as unknown as AuthRequest,
      response(),
      badNext,
    );
    expect(badNext).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });
});

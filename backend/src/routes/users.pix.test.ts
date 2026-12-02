import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { AuthRequest } from '../middleware/auth.js';
const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../config/database.js', () => ({ query }));
vi.mock('../services/email.js', () => ({ sendAccountDeletionEmail: vi.fn() }));
import router from './users.js';
const handler = (method: string) => {
  const layer = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: unknown }> } }> }).stack.find(x => x.route?.path === '/me/pix' && x.route.methods[method]);
  return layer!.route!.stack.at(-1)!.handle as (req: AuthRequest, res: Response, next: (err?: unknown) => void) => Promise<void>;
};
describe('perfil Pix', () => {
  it('usa o usuário autenticado e persiste valores normalizados', async () => {
    query.mockReset().mockResolvedValue({ rows: [{ id: 'owner' }] });
    const json = vi.fn(); const next = vi.fn();
    await handler('put')({ user: { sub: 'owner' }, body: { type: 'EMAIL', key: ' X@EXAMPLE.COM ', receiverName: 'José', receiverCity: 'Recife' } } as unknown as AuthRequest, { json } as unknown as Response, next);
    expect(next).not.toHaveBeenCalled();
    expect(query.mock.calls[0][0]).toContain('WHERE id = $1 AND deleted_at IS NULL');
    expect(query.mock.calls[0][1]).toEqual(['owner', 'EMAIL', 'x@example.com', 'JOSE', 'RECIFE']);
  });
  it('recusa dados inválidos antes de consultar o banco', async () => {
    query.mockReset(); const next = vi.fn();
    await handler('put')({ user: { sub: 'owner' }, body: { type: 'CPF', key: '11111111111', receiverName: 'A', receiverCity: 'B' } } as unknown as AuthRequest, {} as Response, next);
    expect(query).not.toHaveBeenCalled(); expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });
});

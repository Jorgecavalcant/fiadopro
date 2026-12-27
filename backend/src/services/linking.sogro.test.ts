vi.mock('../config/database.js', () => ({ query: vi.fn(), getClient: vi.fn(), default: {} }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '../config/database.js';
import { linkCustomer } from './linking.js';

const mockQuery = vi.mocked(query);
const rows = (data: unknown[]) => ({ rows: data, rowCount: data.length });

beforeEach(() => {
  mockQuery.mockReset();
});

describe('linkCustomer — confirmação de identidade', () => {
  it('não vincula por telefone sem verificação e mantém vínculo preexistente intacto', async () => {
    mockQuery.mockResolvedValueOnce(
      rows([
        {
          id: 'customer-1',
          owner_user_id: 'owner-1',
          email: null,
          phone: '000',
          linked_user_id: 'existing-link',
        },
      ]) as never,
    );

    await expect(linkCustomer('customer-1')).resolves.toBeNull();
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('exige confirmação quando a conta está configurada para confirmar e-mail', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'customer-2',
            owner_user_id: 'owner-1',
            email: 'cliente@example.test',
            phone: null,
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('customer-2')).resolves.toBeNull();
    expect(String(mockQuery.mock.calls[1][0])).toContain(
      'email_confirmation_required = FALSE OR email_confirmed_at IS NOT NULL',
    );
  });

  it('mantém o vínculo automático por e-mail quando a confirmação não é exigida', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'customer-3',
            owner_user_id: 'owner-1',
            email: 'cliente@example.test',
            phone: '000',
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-1' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('customer-3')).resolves.toBe('user-1');
    expect(String(mockQuery.mock.calls[1][0])).toContain(
      'email_confirmation_required = FALSE OR email_confirmed_at IS NOT NULL',
    );
    expect(String(mockQuery.mock.calls[1][0])).not.toContain('fn_norm_phone');
  });
});

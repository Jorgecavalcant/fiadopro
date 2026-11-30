vi.mock('../config/database.js', () => ({ query: vi.fn(), getClient: vi.fn(), default: {} }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '../config/database.js';
import { ensureAdminRole, linkCustomer } from './linking.js';

const mockQuery = vi.mocked(query);
const rows = (data: unknown[]) => ({ rows: data, rowCount: data.length });

beforeEach(() => {
  mockQuery.mockReset();
});

describe('linkCustomer phone-first without phone_verified_at', () => {
  it('links a customer by email only', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: 'sogro@example.com',
            phone: null,
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-sogro' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBe('user-sogro');
  });

  it('queues a review when email and phone match different users', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: 'person@example.com',
            phone: '62999991234',
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-phone' }]) as never)
      .mockResolvedValueOnce(rows([{ id: 'user-email' }]) as never)
      .mockResolvedValueOnce(rows([]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBeNull();
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes('link_review_queue'))).toBe(
      true,
    );
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes('phone_verified_at'))).toBe(
      false,
    );
  });

  it('links a phone match without verification', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: null,
            phone: '62999991234',
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-phone' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBe('user-phone');
  });

  it('prefers phone over email when both match the same user', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: 'same@example.com',
            phone: '62999991234',
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-same' }]) as never)
      .mockResolvedValueOnce(rows([{ id: 'user-same' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBe('user-same');
  });
});

describe('ensureAdminRole', () => {
  it('keeps other admins and promotes only an active, non-deleted ADMIN_EMAIL', async () => {
    const previousAdminEmail = process.env.ADMIN_EMAIL;
    process.env.ADMIN_EMAIL = 'admin@example.com';
    mockQuery.mockResolvedValueOnce(rows([]) as never);
    try {
      await ensureAdminRole();
      expect(mockQuery).toHaveBeenCalledTimes(1);
      expect(String(mockQuery.mock.calls[0][0])).toMatch(/role\s*=\s*\$1/i);
      expect(String(mockQuery.mock.calls[0][0])).toMatch(
        /deleted_at IS NULL AND is_active = TRUE/i,
      );
      expect(String(mockQuery.mock.calls[0][0])).not.toMatch(/role\s*=\s*'user'/i);
      expect(mockQuery.mock.calls[0][1]).toEqual(['admin', 'admin@example.com']);
    } finally {
      if (previousAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
      else process.env.ADMIN_EMAIL = previousAdminEmail;
    }
  });
});

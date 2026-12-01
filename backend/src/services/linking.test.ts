vi.mock('../config/database.js', () => ({ query: vi.fn(), getClient: vi.fn(), default: {} }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '../config/database.js';
import { ensureAdminRole, linkCustomer, relinkCustomersForUser } from './linking.js';

const mockQuery = vi.mocked(query);

const rows = (data: unknown[]) => ({ rows: data, rowCount: data.length });

beforeEach(() => {
  mockQuery.mockReset();
  delete process.env.ADMIN_EMAIL;
});

describe('linkCustomer', () => {
  it('links by email when the account does not require email confirmation', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: 'a@example.com',
            phone: null,
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-1' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBe('user-1');
    expect(String(mockQuery.mock.calls[1][0])).toContain(
      'email_confirmation_required = FALSE OR email_confirmed_at IS NOT NULL',
    );
  });

  it('does not link a matching email when confirmation is required but incomplete', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([{ id: 'c1', owner_user_id: 'owner', email: 'a@example.com', phone: null, linked_user_id: null }]) as never,
      )
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBeNull();
    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(String(mockQuery.mock.calls[1][0])).toContain(
      'email_confirmation_required = FALSE OR email_confirmed_at IS NOT NULL',
    );
  });

  it('does not link by phone even when a user has the same phone', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([{ id: 'c1', owner_user_id: 'owner', email: null, phone: '000', linked_user_id: null }]) as never,
      )
      .mockResolvedValueOnce(rows([]) as never);

    await expect(linkCustomer('c1')).resolves.toBeNull();
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(String(mockQuery.mock.calls[0][0])).not.toMatch(/FROM users.*phone/i);
  });

  it('does not change an existing link when no verified email match exists', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: null,
            phone: '000',
            linked_user_id: 'existing-link',
          },
        ]) as never,
      );

    await expect(linkCustomer('c1')).resolves.toBeNull();
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('includes an owner guard when updating the customer link', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c1',
            owner_user_id: 'owner',
            email: 'a@example.com',
            phone: null,
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-1' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await linkCustomer('c1');

    expect(mockQuery.mock.calls.some(([sql]) => /owner_user_id|id <> \$2/i.test(String(sql)))).toBe(
      true,
    );
  });
});

describe('relinkCustomersForUser', () => {
  it('relinks only unlinked candidate customers and returns the number linked', async () => {
    mockQuery
      .mockResolvedValueOnce(
        rows([
          { email: 'a@example.com', email_confirmation_required: true, email_confirmed_at: new Date() },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'c9' }]) as never)
      .mockResolvedValueOnce(
        rows([
          {
            id: 'c9',
            owner_user_id: 'owner',
            email: 'a@example.com',
            phone: null,
            linked_user_id: null,
          },
        ]) as never,
      )
      .mockResolvedValueOnce(rows([{ id: 'user-1' }]) as never)
      .mockResolvedValueOnce(rows([]) as never);

    await expect(relinkCustomersForUser('user-1')).resolves.toBe(1);
    expect(mockQuery).toHaveBeenCalledTimes(5);
    expect(String(mockQuery.mock.calls[1][0])).toMatch(/linked_user_id IS NULL/);
    expect(String(mockQuery.mock.calls[1][0])).not.toContain('fn_norm_phone');
  });

  it('does not search candidates for an account without confirmed email', async () => {
    mockQuery.mockResolvedValueOnce(
      rows([
        { email: 'a@example.com', email_confirmation_required: true, email_confirmed_at: null },
      ]) as never,
    );
    mockQuery.mockResolvedValueOnce(rows([]) as never);

    await expect(relinkCustomersForUser('user-1')).resolves.toBe(0);
    expect(mockQuery.mock.calls[1][1]).toEqual(['user-1', null]);
  });
});

describe('ensureAdminRole', () => {
  it('does nothing when ADMIN_EMAIL is not configured', async () => {
    await ensureAdminRole();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('only promotes the configured active admin email and never demotes other admins', async () => {
    process.env.ADMIN_EMAIL = 'admin@example.com';
    mockQuery.mockResolvedValueOnce(rows([]) as never);

    await ensureAdminRole();

    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(String(mockQuery.mock.calls[0][0])).toMatch(
      /lower\(email\).*deleted_at IS NULL AND is_active = TRUE/i,
    );
    expect(String(mockQuery.mock.calls[0][0])).not.toMatch(/role\s*=\s*'user'/i);
    expect(mockQuery.mock.calls[0][1]).toEqual(['admin', 'admin@example.com']);
  });
});

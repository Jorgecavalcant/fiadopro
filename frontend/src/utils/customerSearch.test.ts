import { describe, expect, it } from 'vitest';
import { matchesCustomerSearch, normalizeCustomerSearch } from './customerSearch';

describe('customer search', () => {
  it('normalizes accents and case', () => {
    expect(normalizeCustomerSearch('  JOSÉ   ')).toBe('jose');
    expect(matchesCustomerSearch({ name: 'José da Silva' }, 'jose')).toBe(true);
  });

  it('matches email and phone digits', () => {
    expect(matchesCustomerSearch({ email: 'ana@example.com' }, 'ANA@EXAMPLE')).toBe(true);
    expect(matchesCustomerSearch({ phone: '+55 (11) 99999-0000' }, '11999990000')).toBe(true);
  });

  it('matches an empty query and rejects unrelated text', () => {
    expect(matchesCustomerSearch({ name: 'Ana' }, '  ')).toBe(true);
    expect(matchesCustomerSearch({ name: 'Ana' }, 'Bruno')).toBe(false);
  });
});

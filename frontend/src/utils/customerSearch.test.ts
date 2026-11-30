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

  it('supports quick launch by unaccented name, partial and full phone, or email', () => {
    const customer = { name: 'Teste Dois Tech42', phone: '(64) 99900-1002', email: 'dois@example.test' };
    expect(matchesCustomerSearch(customer, 'DÓIS')).toBe(true);
    expect(matchesCustomerSearch(customer, '99900')).toBe(true);
    expect(matchesCustomerSearch(customer, '64999001002')).toBe(true);
    expect(matchesCustomerSearch(customer, 'dois@example.test')).toBe(true);
  });

  it('matches an empty query and rejects unrelated text', () => {
    expect(matchesCustomerSearch({ name: 'Ana' }, '  ')).toBe(true);
    expect(matchesCustomerSearch({ name: 'Ana' }, 'Bruno')).toBe(false);
  });
});

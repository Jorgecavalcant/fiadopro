import { describe, expect, it } from 'vitest';
import type { CustomerWithBalance } from '../types';
import { getVisibleCustomers } from './customerList';

const customer = (id: string, name: string, rawBalance: number, details: Partial<CustomerWithBalance> = {}): CustomerWithBalance => ({
  id, name, rawBalance, balance: rawBalance, phone: '', createdAt: 0, lastActivity: 0, isOverdue: false, ...details,
});

describe('getVisibleCustomers', () => {
  const customers = [
    customer('zero', 'Bruno', 0),
    customer('small-debt', 'Ana', 10),
    customer('large-debt', 'Caio', 80),
    customer('credit', 'Dora', -35),
  ];

  it('filters by receivable and payable balance', () => {
    expect(getVisibleCustomers(customers, '', 'receivable').map(({ id }) => id)).toEqual(['large-debt', 'small-debt']);
    expect(getVisibleCustomers(customers, '', 'payable').map(({ id }) => id)).toEqual(['credit']);
  });

  it('sorts receivables first by amount, then payables, then settled accounts', () => {
    expect(getVisibleCustomers(customers, '', 'all').map(({ id }) => id)).toEqual(['large-debt', 'small-debt', 'credit', 'zero']);
  });

  it('uses the shared accent, phone and email search', () => {
    const searchable = [customer('one', 'José da Silva', 1, { phone: '+55 (11) 99999-0000', email: 'jose@example.com' })];
    expect(getVisibleCustomers(searchable, 'jose', 'all')).toHaveLength(1);
    expect(getVisibleCustomers(searchable, '11999990000', 'all')).toHaveLength(1);
    expect(getVisibleCustomers(searchable, 'EXAMPLE', 'all')).toHaveLength(1);
  });
});

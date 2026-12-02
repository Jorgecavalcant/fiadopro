import { describe, expect, it } from 'vitest';
import { remainingDebtCents } from '../utils/pixCharge';
import type { Transaction } from '../types';

const debt: Transaction = {
  id: 'debt-1', customerId: 'customer-1', amount: 100, type: 'DEBT', description: 'Compra',
  timestamp: 1, status: 'CONFIRMED',
};

describe('remainingDebtCents', () => {
  it('subtracts confirmed and pending payments linked to the debt', () => {
    const payments: Transaction[] = [
      { ...debt, id: 'paid-1', type: 'PAYMENT', amount: 20, appliesToTransactionId: debt.id },
      { ...debt, id: 'paid-2', type: 'PAYMENT', amount: 15.5, status: 'PENDING', appliesToTransactionId: debt.id },
      { ...debt, id: 'other', type: 'PAYMENT', amount: 50 },
    ];
    expect(remainingDebtCents(debt, payments)).toBe(6450);
  });

  it('ignores deleted payments and never returns a negative amount', () => {
    const payments: Transaction[] = [
      { ...debt, id: 'paid-1', type: 'PAYMENT', amount: 120, appliesToTransactionId: debt.id },
      { ...debt, id: 'deleted', type: 'PAYMENT', amount: 100, deletedAt: Date.now(), appliesToTransactionId: debt.id },
    ];
    expect(remainingDebtCents(debt, payments)).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { getStablePixChargeId, remainingDebtCents, stablePixChargeId } from '../utils/pixCharge';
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

  it('uses reconciled installment balance including legacy group payments', () => {
    const installment: Transaction = { ...debt, installmentGroupId: 'group-1', installmentNumber: 1 };
    const transactions: Transaction[] = [
      installment,
      { ...debt, id: 'group-payment', type: 'PAYMENT', amount: 40, installmentGroupId: 'group-1' },
    ];
    expect(remainingDebtCents(installment, transactions)).toBe(6000);
  });

  it('allocates a new stable ID when the previous receipt was cancelled', () => {
    const key = 'pix-charge';
    const previousId = '123e4567-e89b-12d3-a456-426614174000';
    const nextId = '123e4567-e89b-12d3-a456-426614174001';
    const values = new Map([[key, previousId]]);
    const storage = {
      getItem: (item: string) => values.get(item) ?? null,
      setItem: (item: string, value: string) => { values.set(item, value); },
    };
    const cancelled: Transaction = { ...debt, id: previousId, type: 'PAYMENT', status: 'CANCELLED' };
    expect(stablePixChargeId(key, [cancelled], storage, () => nextId)).toBe(nextId);
    expect(values.get(key)).toBe(nextId);
  });

  it('keeps one charge ID for the open flow if storage is unavailable', () => {
    const ref = { current: { key: '', id: '' } };
    const ids = ['123e4567-e89b-12d3-a456-426614174000', '123e4567-e89b-12d3-a456-426614174001'];
    const createId = () => ids.shift()!;
    const first = getStablePixChargeId(ref, 'same-charge', [], null, createId);
    const nextRender = getStablePixChargeId(ref, 'same-charge', [{ ...debt, id: 'unrelated' }], null, createId);
    expect(nextRender).toBe(first);
    expect(ids).toHaveLength(1);
  });
});

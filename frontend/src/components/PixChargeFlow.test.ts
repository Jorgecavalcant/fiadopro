import { describe, expect, it } from 'vitest';
import { getStablePixChargeId, remainingDebtCents, stablePixChargeId } from '../utils/pixCharge';
import type { Transaction } from '../types';

const debt: Transaction = {
  id: 'debt-1', customerId: 'customer-1', amount: 100, type: 'DEBT', description: 'Compra',
  timestamp: 1, status: 'CONFIRMED',
};

describe('remainingDebtCents', () => {
  it('mantém o valor integral quando ainda não há pagamentos', () => {
    expect(remainingDebtCents(debt, [debt])).toBe(10000);
  });

  it('subtracts confirmed and pending payments linked to the debt', () => {
    const payments: Transaction[] = [
      { ...debt, id: 'paid-1', type: 'PAYMENT', amount: 20, appliesToTransactionId: debt.id },
      { ...debt, id: 'paid-2', type: 'PAYMENT', amount: 15.5, status: 'PENDING', appliesToTransactionId: debt.id },
      { ...debt, id: 'other', type: 'PAYMENT', amount: 50 },
    ];
    expect(remainingDebtCents(debt, payments)).toBe(1450);
  });

  it('desconta pagamento parcial antigo sem vínculo com o fiado', () => {
    const payment: Transaction = { ...debt, id: 'legacy-payment', type: 'PAYMENT', amount: 30, appliesToTransactionId: undefined, selectedDebtIds: undefined };
    expect(remainingDebtCents(debt, [debt, payment])).toBe(7000);
  });

  it('não abate pagamentos de outro cliente e aplica vários pagamentos do cliente', () => {
    const payments: Transaction[] = [
      { ...debt, id: 'p1', type: 'PAYMENT', amount: 20 },
      { ...debt, id: 'p2', type: 'PAYMENT', amount: 15 },
      { ...debt, id: 'other-customer', customerId: 'customer-2', type: 'PAYMENT', amount: 90 },
    ];
    expect(remainingDebtCents(debt, [debt, ...payments])).toBe(6500);
  });

  it('não desconta duas vezes pagamento vinculado ou alocado', () => {
    const linked: Transaction = { ...debt, id: 'linked', type: 'PAYMENT', amount: 30, appliesToTransactionId: debt.id, allocations: [{ debtId: debt.id, amount: 30 }] };
    expect(remainingDebtCents(debt, [debt, linked])).toBe(7000);
  });

  it('respeita os fiados selecionados enquanto allocations aguardam sincronização', () => {
    const first: Transaction = { ...debt, id: 'first', timestamp: 1 };
    const second: Transaction = { ...debt, id: 'second', timestamp: 2 };
    const payment: Transaction = { ...debt, id: 'selected-payment', type: 'PAYMENT', amount: 30, selectedDebtIds: [second.id] };
    expect(remainingDebtCents(second, [first, second, payment])).toBe(7000);
    expect(remainingDebtCents(first, [first, second, payment])).toBe(10000);
  });

  it('retorna zero quando pagamentos quitam a dívida', () => {
    const payment: Transaction = { ...debt, id: 'settlement', type: 'PAYMENT', amount: 100 };
    expect(remainingDebtCents(debt, [debt, payment])).toBe(0);
  });

  it('ignores deleted payments and never returns a negative amount', () => {
    const payments: Transaction[] = [
      { ...debt, id: 'paid-1', type: 'PAYMENT', amount: 120, appliesToTransactionId: debt.id },
      { ...debt, id: 'deleted', type: 'PAYMENT', amount: 100, deletedAt: Date.now(), appliesToTransactionId: debt.id },
    ];
    expect(remainingDebtCents(debt, payments)).toBe(0);
  });

  it('caps malformed allocations at payment amount and at each debt balance', () => {
    const other: Transaction = { ...debt, id: 'debt-2', amount: 100, timestamp: 2 };
    const payment: Transaction = { ...debt, id: 'malformed', type: 'PAYMENT', amount: 30, allocations: [
      { debtId: debt.id, amount: 130 }, { debtId: other.id, amount: 20 },
    ] };
    expect(remainingDebtCents(debt, [debt, other, payment])).toBe(7000);
    expect(remainingDebtCents(other, [debt, other, payment])).toBe(10000);
  });

  it('uses one oldest-first allocation for unlinked payments across several debts', () => {
    const first: Transaction = { ...debt, id: 'old', amount: 10, timestamp: 1 };
    const second: Transaction = { ...debt, id: 'new', amount: 20, timestamp: 2 };
    const payment: Transaction = { ...debt, id: 'legacy', type: 'PAYMENT', amount: 15, timestamp: 3 };
    expect(remainingDebtCents(first, [first, second, payment])).toBe(0);
    expect(remainingDebtCents(second, [first, second, payment])).toBe(1500);
  });

  it('redistributes installment group payment excess into another open debt', () => {
    const groupDebt: Transaction = { ...debt, id: 'group-debt', amount: 10, installmentGroupId: 'group-1' };
    const otherDebt: Transaction = { ...debt, id: 'other-debt', amount: 20, timestamp: 2 };
    const groupPayment: Transaction = { ...debt, id: 'group-payment', type: 'PAYMENT', amount: 30, installmentGroupId: 'group-1' };
    expect(remainingDebtCents(groupDebt, [groupDebt, otherDebt, groupPayment])).toBe(0);
    expect(remainingDebtCents(otherDebt, [groupDebt, otherDebt, groupPayment])).toBe(0);
  });

  it('redistributes explicitly linked abatement excess into another open debt', () => {
    const first: Transaction = { ...debt, id: 'first', amount: 10 };
    const second: Transaction = { ...debt, id: 'second', amount: 20, timestamp: 2 };
    const abatement: Transaction = { ...debt, id: 'abatement', type: 'ABATIMENTO', amount: 30, appliesToTransactionId: first.id };
    expect(remainingDebtCents(first, [first, second, abatement])).toBe(0);
    expect(remainingDebtCents(second, [first, second, abatement])).toBe(0);
  });

  it('arredonda cada valor para centavos antes de reconciliar', () => {
    const centsDebt: Transaction = { ...debt, amount: 1.01 };
    const centsPayment: Transaction = { ...debt, id: 'cents', type: 'PAYMENT', amount: 0.1 + 0.2, appliesToTransactionId: centsDebt.id };
    expect(remainingDebtCents(centsDebt, [centsDebt, centsPayment])).toBe(71);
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

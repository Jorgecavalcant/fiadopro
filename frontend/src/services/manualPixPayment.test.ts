import { describe, expect, it, vi } from 'vitest';
import { queueManualPixPayment } from './manualPixPayment';
import type { Customer, Transaction } from '../types';

const customer = { id: 'c', name: 'Ana', linkedUserId: 'user' } as Customer;
const debt: Transaction = { id: 'd', customerId: 'c', type: 'DEBT', amount: 100, timestamp: 1, status: 'CONFIRMED', description: 'Parcela', installmentGroupId: 'g', installmentNumber: 1 };
const id = 'bbbbbbbb-0000-4000-8000-000000000010';
const setup = () => {
  let state = [debt];
  const setTransactions = vi.fn((update: (previous: Transaction[]) => Transaction[]) => { state = update(state); });
  return { input: { id, timestamp: 2, customer, amountCents: 5000, transactions: state, setTransactions }, getState: () => state };
};
describe('registro manual Pix', () => {
  it('insere no estado da fila e mantém vínculo e dados da parcela', () => {
    const s = setup();
    const result = queueManualPixPayment({ ...s.input, installment: { groupId: 'g', transactionId: 'd' } });
    expect(result.kind).toBe('queued');
    expect(s.getState()[1]).toMatchObject({ id, status: 'PENDING', paymentMethod: 'PIX', appliesToTransactionId: 'd', installmentGroupId: 'g', pixPendingSync: true });
  });
  it('vincula recebimento manual a uma dívida avulsa', () => {
    const s = setup();
    const result = queueManualPixPayment({ ...s.input, appliesToTransactionId: 'd' });
    expect(result.kind).toBe('queued');
    expect(s.getState()[1]).toMatchObject({ appliesToTransactionId: 'd', type: 'PAYMENT', paymentMethod: 'PIX' });
  });
  it('exige aceite do crédito e não registra antes dele', () => {
    const s = setup();
    expect(queueManualPixPayment({ ...s.input, amountCents: 12000 })).toEqual({ kind: 'credit_confirmation_required', owedCents: 10000, extraCents: 2000 });
    expect(s.input.setTransactions).not.toHaveBeenCalled();
    expect(queueManualPixPayment({ ...s.input, amountCents: 12000, creditConfirmed: true }).kind).toBe('queued');
  });
  it('valida saldo e confirmação de quitação', () => {
    const s = setup();
    expect(queueManualPixPayment({ ...s.input, installment: { groupId: 'g', transactionId: 'd' }, amountCents: 10001 }).kind).toBe('invalid');
    expect(queueManualPixPayment({ ...s.input, installment: { groupId: 'g', settlement: true }, amountCents: 10000 }).kind).toBe('settlement_confirmation_required');
    expect(queueManualPixPayment({ ...s.input, installment: { groupId: 'g', settlement: true }, settlementConfirmed: true, amountCents: 10000 }).kind).toBe('queued');
  });
});

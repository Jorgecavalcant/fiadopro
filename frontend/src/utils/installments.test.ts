import { describe, expect, it } from 'vitest';
import { Transaction } from '../types';
import { summarizeInstallmentGroup } from './installments';

const debt = (
  id: string,
  installmentNumber: number,
  amount = 100,
  status: Transaction['status'] = 'CONFIRMED',
): Transaction => ({
  id,
  customerId: 'customer-1',
  amount,
  type: 'DEBT',
  description: `Parcela ${installmentNumber}`,
  timestamp: installmentNumber,
  status,
  installmentNumber,
  installmentGroupId: 'group-1',
});

const payment = (id: string, amount: number, fields: Partial<Transaction> = {}): Transaction => ({
  id,
  customerId: 'customer-1',
  amount,
  type: 'PAYMENT',
  description: 'Pagamento',
  timestamp: 10,
  status: 'CONFIRMED',
  ...fields,
});

describe('summarizeInstallmentGroup', () => {
  it('vincula o pagamento à parcela selecionada mesmo se não for a primeira', () => {
    const result = summarizeInstallmentGroup(
      [debt('debt-1', 1), debt('debt-2', 2)],
      [payment('payment-2', 100, { appliesToTransactionId: 'debt-2' })],
    );

    expect([...result.paidTransactionIds]).toEqual(['debt-2']);
    expect(result.remaining).toBe(100);
  });

  it('trata pagamentos pendentes como saldo pago e ignora rejeitados, cancelados e excluídos', () => {
    const result = summarizeInstallmentGroup(
      [debt('debt-1', 1), debt('debt-2', 2)],
      [
        payment('pending', 100, { status: 'PENDING', installmentGroupId: 'group-1' }),
        payment('rejected', 50, { status: 'REJECTED', installmentGroupId: 'group-1' }),
        payment('cancelled', 50, { status: 'CANCELLED', installmentGroupId: 'group-1' }),
        payment('deleted', 50, { installmentGroupId: 'group-1', deletedAt: 1 }),
      ],
    );

    expect([...result.paidTransactionIds]).toEqual(['debt-1']);
    expect(result.totalPaid).toBe(100);
    expect(result.remaining).toBe(100);
  });

  it('não considera dívidas recusadas, canceladas ou excluídas no restante', () => {
    const rejected = { ...debt('debt-rejected', 2, 80), status: 'REJECTED' as const };
    const cancelled = { ...debt('debt-cancelled', 3, 70), status: 'CANCELLED' as const };
    const deleted = { ...debt('debt-deleted', 4, 60), deletedAt: 1 };
    const result = summarizeInstallmentGroup(
      [debt('debt-1', 1, 100), rejected, cancelled, deleted],
      [],
    );

    expect(result.totalAmount).toBe(100);
    expect(result.remaining).toBe(100);
    expect([...result.paidTransactionIds]).toEqual([]);
  });

  it('trata pagamento vinculado a parcela excluída como pagamento sem vínculo', () => {
    const result = summarizeInstallmentGroup(
      [debt('debt-1', 1)],
      [
        payment('payment-deleted-target', 100, {
          installmentGroupId: 'group-1',
          appliesToTransactionId: 'deleted-debt',
        }),
      ],
    );

    expect(result.totalPaid).toBe(100);
    expect(result.remaining).toBe(0);
    expect([...result.paidTransactionIds]).toEqual(['debt-1']);
  });

  it('permite quitar o restante com um único pagamento de grupo e mantém compatibilidade com pagamentos antigos', () => {
    const debts = [debt('debt-1', 1), debt('debt-2', 2), debt('debt-3', 3)];
    const afterFirstPayment = summarizeInstallmentGroup(debts, [
      payment('legacy-payment', 100, { installmentGroupId: 'group-1' }),
    ]);
    const afterSettlement = summarizeInstallmentGroup(debts, [
      payment('legacy-payment', 100, { installmentGroupId: 'group-1' }),
      payment('settlement', afterFirstPayment.remaining, { installmentGroupId: 'group-1' }),
    ]);

    expect(afterFirstPayment.remaining).toBe(200);
    expect(afterSettlement.remaining).toBe(0);
    expect(afterSettlement.paidTransactionIds.size).toBe(3);
  });

  it('combina pagamento direto parcial com saldo de quitação do grupo na mesma parcela', () => {
    const result = summarizeInstallmentGroup([debt('debt-1', 1)], [
      payment('partial-direct', 80, { appliesToTransactionId: 'debt-1' }),
      payment('settlement', 20, { installmentGroupId: 'group-1' }),
    ]);

    expect(result.remaining).toBe(0);
    expect([...result.paidTransactionIds]).toEqual(['debt-1']);
  });

  it('aloca excedente legado de pagamento direto na parcela seguinte sem divergir do saldo total', () => {
    const result = summarizeInstallmentGroup(
      [debt('debt-1', 1), debt('debt-2', 2)],
      [payment('legacy-overpayment', 150, { appliesToTransactionId: 'debt-1' })],
    );

    expect(result.remaining).toBe(50);
    expect(result.remainingByTransactionId.get('debt-1')).toBe(0);
    expect(result.remainingByTransactionId.get('debt-2')).toBe(50);
    expect([...result.paidTransactionIds]).toEqual(['debt-1']);
  });

  it('considera pagamento antigo sem grupo no saldo das parcelas do cliente', () => {
    const debts = [debt('debt-1', 1), debt('debt-2', 2)];
    const result = summarizeInstallmentGroup(debts, [...debts, payment('old-unlinked', 30)]);
    expect(result.remainingByTransactionId.get('debt-1')).toBe(70);
    expect(result.remainingByTransactionId.get('debt-2')).toBe(100);
    expect(result.remaining).toBe(170);
  });

  it('não aplica pagamento sem vínculo de outro cliente ao grupo', () => {
    const groupDebt = debt('group-debt', 1);
    const otherCustomerDebt = { ...debt('other-debt', 1), customerId: 'customer-2' };
    const otherPayment = { ...payment('other-payment', 100), customerId: 'customer-2' };
    const result = summarizeInstallmentGroup([groupDebt], [groupDebt, otherCustomerDebt, otherPayment]);
    expect(result.remaining).toBe(100);
    expect(result.paidTransactionIds.size).toBe(0);
  });
});

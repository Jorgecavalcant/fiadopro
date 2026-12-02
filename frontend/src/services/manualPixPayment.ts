import type { Customer, Transaction } from '../types';
import { computeRawBalance } from '../utils/credit';
import { summarizeInstallmentGroup } from '../utils/installments';
import { createManualPixPayment } from '../utils/pix';

export type ManualPixResult =
  | { kind: 'queued'; transaction: Transaction }
  | { kind: 'credit_confirmation_required'; owedCents: number; extraCents: number }
  | { kind: 'settlement_confirmation_required' }
  | { kind: 'invalid'; message: string };

/** Chamar somente após o lojista verificar o recebimento. O setter é o mesmo do App. */
export function queueManualPixPayment(input: {
  id: string; timestamp: number; customer: Customer; amountCents: number;
  transactions: Transaction[]; ownerUserId?: string;
  appliesToTransactionId?: string;
  installment?: { groupId: string; transactionId?: string; settlement?: boolean };
  creditConfirmed?: boolean; settlementConfirmed?: boolean;
  setTransactions: (update: (previous: Transaction[]) => Transaction[]) => void;
}): ManualPixResult {
  const { customer, amountCents, transactions, installment } = input;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.id) ||
      !Number.isSafeInteger(amountCents) || amountCents <= 0 || !Number.isFinite(input.timestamp) ||
      !customer.id || customer.isActive === false || customer.isCounterpart || transactions.some(t => t.id === input.id)) {
    return { kind: 'invalid', message: 'Pagamento ou cliente inválido.' };
  }
  let installmentNumber: number | undefined;
  if (installment) {
    const debts = transactions.filter(t => t.customerId === customer.id && t.installmentGroupId === installment.groupId && t.type === 'DEBT');
    const summary = summarizeInstallmentGroup(debts, transactions.filter(t => t.customerId === customer.id));
    const target = debts.find(t => t.id === installment.transactionId && !t.deletedAt && (t.status === 'CONFIRMED' || t.status === 'PENDING'));
    if (!debts.length || (installment.transactionId && !target) || (!installment.settlement && !target) || (installment.settlement && installment.transactionId))
      return { kind: 'invalid', message: 'Parcela ou empréstimo inválido.' };
    const remaining = installment.settlement ? summary.remaining : summary.remainingByTransactionId.get(target!.id) ?? 0;
    if (remaining <= 0 || (installment.settlement ? amountCents !== Math.round(remaining * 100) : amountCents > Math.round(remaining * 100)))
      return { kind: 'invalid', message: 'Valor incompatível com o saldo da parcela ou empréstimo.' };
    if (installment.settlement && !input.settlementConfirmed) return { kind: 'settlement_confirmation_required' };
    installmentNumber = target?.installmentNumber;
  }
  const relevant = transactions.filter(t => t.customerId === customer.id && t.status === 'CONFIRMED' && !t.deletedAt);
  const owedCents = Math.max(0, Math.round(computeRawBalance(relevant) * 100));
  if (amountCents > owedCents && !input.creditConfirmed)
    return { kind: 'credit_confirmation_required', owedCents, extraCents: amountCents - owedCents };
  const transaction: Transaction = {
    ...createManualPixPayment({ id: input.id, customerId: customer.id, amountCents, timestamp: input.timestamp, linked: Boolean(customer.linkedUserId), appliesToTransactionId: input.appliesToTransactionId ?? installment?.transactionId, creditConfirmed: input.creditConfirmed }),
    ownerUserId: input.ownerUserId, installmentGroupId: installment?.groupId, installmentNumber,
    isInstallmentSettlement: installment?.settlement === true, pixPendingSync: true,
  };
  input.setTransactions(previous => previous.some(t => t.id === transaction.id) ? previous : [...previous, transaction]);
  return { kind: 'queued', transaction };
}

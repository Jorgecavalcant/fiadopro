import type { Transaction } from '../types';

export function remainingDebtCents(debt: Transaction, transactions: Transaction[]) {
  const payments = transactions.filter((tx) => tx.type === 'PAYMENT' && tx.appliesToTransactionId === debt.id
    && (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !tx.deletedAt)
    .reduce((sum, tx) => sum + Math.round(tx.amount * 100), 0);
  return Math.max(0, Math.round(debt.amount * 100) - payments);
}

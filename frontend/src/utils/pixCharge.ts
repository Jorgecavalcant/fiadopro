import type { Transaction } from '../types';
import { summarizeInstallmentGroup } from './installments';

export function remainingDebtCents(debt: Transaction, transactions: Transaction[]) {
  if (debt.installmentGroupId) {
    const customerTransactions = transactions.filter((tx) => tx.customerId === debt.customerId);
    const debts = customerTransactions.filter((tx) => tx.type === 'DEBT' && tx.installmentGroupId === debt.installmentGroupId);
    const summary = summarizeInstallmentGroup(debts, customerTransactions);
    return Math.max(0, Math.round((summary.remainingByTransactionId.get(debt.id) ?? 0) * 100));
  }
  const payments = transactions.filter((tx) => tx.customerId === debt.customerId && tx.type === 'PAYMENT'
    && (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !tx.deletedAt)
    .reduce((sum, tx) => sum + (tx.appliesToTransactionId === debt.id ? Math.round(tx.amount * 100) : 0)
      + (tx.allocations ?? []).filter((a) => a.debtId === debt.id).reduce((n, a) => n + Math.round(a.amount * 100), 0), 0);
  return Math.max(0, Math.round(debt.amount * 100) - payments);
}

export function stablePixChargeId(
  key: string,
  transactions: Transaction[],
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage,
  createId: () => string = () => crypto.randomUUID(),
) {
  try {
    const stored = storage?.getItem(key);
    if (stored && /^[0-9a-f-]{36}$/i.test(stored)) {
      const previous = transactions.find((transaction) => transaction.id === stored);
      if (!previous || (!previous.deletedAt && previous.status !== 'CANCELLED' && previous.status !== 'REJECTED')) return stored;
    }
  } catch { /* storage may be unavailable in a restricted webview */ }
  const id = createId();
  try { storage?.setItem(key, id); } catch { /* keep this charge usable for the current session */ }
  return id;
}

export function getStablePixChargeId(
  ref: { current: { key: string; id: string } },
  key: string,
  transactions: Transaction[],
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
  createId?: () => string,
) {
  const previous = ref.current;
  const wasCancelled = previous.key === key && transactions.some((transaction) =>
    transaction.id === previous.id && (transaction.deletedAt || transaction.status === 'CANCELLED' || transaction.status === 'REJECTED'));
  if (previous.key !== key || !previous.id || wasCancelled) {
    ref.current = { key, id: stablePixChargeId(key, transactions, storage, createId) };
  }
  return ref.current.id;
}

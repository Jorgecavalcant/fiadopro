import type { Transaction } from '../types';
import { reconcileDebtBalances } from '../../../backend/src/domain/balance.ts';

export function remainingDebtCents(debt: Transaction, transactions: Transaction[]) {
  const customerTransactions = transactions.filter((tx) => tx.customerId === debt.customerId);
  const customerDebts = customerTransactions.filter((tx) => tx.type === 'DEBT'
    && (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !tx.deletedAt);
  if (!customerDebts.some((tx) => tx.id === debt.id)) customerDebts.push(debt);
  const balances = reconcileDebtBalances(customerDebts, customerTransactions);
  return balances.get(debt.id) ?? 0;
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

import type { Transaction } from '../types';
import { summarizeInstallmentGroup } from './installments';

export function remainingDebtCents(debt: Transaction, transactions: Transaction[]) {
  if (debt.installmentGroupId) {
    const customerTransactions = transactions.filter((tx) => tx.customerId === debt.customerId);
    const debts = customerTransactions.filter((tx) => tx.type === 'DEBT' && tx.installmentGroupId === debt.installmentGroupId);
    const summary = summarizeInstallmentGroup(debts, customerTransactions);
    return Math.max(0, Math.round((summary.remainingByTransactionId.get(debt.id) ?? 0) * 100));
  }
  const customerDebts = transactions
    .filter((tx) => tx.customerId === debt.customerId && tx.type === 'DEBT'
      && (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !tx.deletedAt)
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  if (!customerDebts.some((tx) => tx.id === debt.id)) customerDebts.push(debt);
  customerDebts.sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  const debtCents = new Map(customerDebts.map((tx) => [tx.id, Math.round(tx.amount * 100)]));
  const paidCents = new Map(customerDebts.map((tx) => [tx.id, 0]));
  const payments = transactions.filter((tx) => tx.customerId === debt.customerId && tx.type === 'PAYMENT'
    && (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !tx.deletedAt)
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  let unallocatedCents = 0;
  for (const payment of payments) {
    const amount = Math.max(0, Math.round(payment.amount * 100));
    const allocations = payment.allocations ?? [];
    if (allocations.length) {
      const allocated = allocations.reduce((sum, allocation) => {
        if (!debtCents.has(allocation.debtId)) return sum;
        const cents = Math.max(0, Math.round(allocation.amount * 100));
        paidCents.set(allocation.debtId, (paidCents.get(allocation.debtId) ?? 0) + cents);
        return sum + cents;
      }, 0);
      unallocatedCents += Math.max(0, amount - allocated);
    } else if (payment.appliesToTransactionId && debtCents.has(payment.appliesToTransactionId)) {
      paidCents.set(payment.appliesToTransactionId, (paidCents.get(payment.appliesToTransactionId) ?? 0) + amount);
    } else if (!payment.appliesToTransactionId && payment.selectedDebtIds?.length) {
      let remaining = amount;
      for (const debtId of payment.selectedDebtIds) {
        if (!debtCents.has(debtId) || remaining <= 0) continue;
        const open = Math.max(0, (debtCents.get(debtId) ?? 0) - (paidCents.get(debtId) ?? 0));
        const applied = Math.min(open, remaining);
        paidCents.set(debtId, (paidCents.get(debtId) ?? 0) + applied);
        remaining -= applied;
      }
      unallocatedCents += remaining;
    } else if (!payment.appliesToTransactionId && !payment.installmentGroupId) {
      // Older payments can lack allocation metadata. Apply their value to this
      // customer's open debts oldest-first, matching the customer balance.
      unallocatedCents += amount;
    }
  }
  for (const customerDebt of customerDebts) {
    const balance = Math.max(0, (debtCents.get(customerDebt.id) ?? 0) - (paidCents.get(customerDebt.id) ?? 0));
    const applied = Math.min(balance, unallocatedCents);
    paidCents.set(customerDebt.id, (paidCents.get(customerDebt.id) ?? 0) + applied);
    unallocatedCents -= applied;
    if (unallocatedCents <= 0) break;
  }
  return Math.max(0, (debtCents.get(debt.id) ?? Math.round(debt.amount * 100)) - (paidCents.get(debt.id) ?? 0));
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

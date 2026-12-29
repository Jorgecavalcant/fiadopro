import { Transaction } from '../types';
import { reconcileDebtBalances } from '../../../backend/src/domain/balance.ts';

const isBalanceEntry = (tx: Transaction): boolean =>
  (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !tx.deletedAt;

export interface InstallmentGroupSummary {
  totalAmount: number;
  totalPaid: number;
  remaining: number;
  paidTransactionIds: Set<string>;
  remainingByTransactionId: Map<string, number>;
}

/**
 * Reconcile parcels against the canonical balance statuses. Direct payments
 * apply to their selected parcel; older group payments without a direct link
 * keep their historical oldest-first allocation.
 */
export function summarizeInstallmentGroup(
  debts: Transaction[],
  payments: Transaction[],
): InstallmentGroupSummary {
  const activeDebts = debts
    .filter((tx) => tx.type === 'DEBT' && isBalanceEntry(tx))
    .sort((a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0));
  const customerId = activeDebts[0]?.customerId;
  const customerEntries = payments.filter((tx) => !customerId || tx.customerId === customerId);
  const allCustomerDebts = customerEntries.filter((tx): tx is Transaction & { id: string } => tx.type === 'DEBT' && Boolean(tx.id) && isBalanceEntry(tx));
  const reconciliationDebts = [...new Map([...allCustomerDebts, ...activeDebts].map((tx) => [tx.id, tx])).values()];
  const reconciled = reconcileDebtBalances(reconciliationDebts, customerEntries);
  const paidTransactionIds = new Set<string>();
  const remainingByTransactionId = new Map<string, number>();
  for (const debt of activeDebts) {
    const remainingCents = reconciled.get(debt.id) ?? Math.round(debt.amount * 100);
    remainingByTransactionId.set(debt.id, remainingCents / 100);
    if (remainingCents === 0) paidTransactionIds.add(debt.id);
  }

  const totalAmountCents = activeDebts.reduce(
    (sum, debt) => sum + Math.round(debt.amount * 100),
    0,
  );
  const remainingCents = [...remainingByTransactionId.values()].reduce((sum, amount) => sum + Math.round(amount * 100), 0);
  const totalPaidCents = Math.max(0, totalAmountCents - remainingCents);
  return {
    totalAmount: totalAmountCents / 100,
    totalPaid: totalPaidCents / 100,
    remaining: remainingCents / 100,
    paidTransactionIds,
    remainingByTransactionId,
  };
}

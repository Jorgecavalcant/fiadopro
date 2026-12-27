import { Transaction } from '../types';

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
  const debtIds = new Set(activeDebts.map((tx) => tx.id));
  const activePayments = payments.filter(
    (tx) =>
      tx.type === 'PAYMENT' &&
      isBalanceEntry(tx) &&
        ((tx.allocations?.some((allocation) => debtIds.has(allocation.debtId))) ||
          (tx.appliesToTransactionId && debtIds.has(tx.appliesToTransactionId)) ||
          (!tx.appliesToTransactionId && Boolean(tx.installmentGroupId) &&
          tx.installmentGroupId === activeDebts[0]?.installmentGroupId)),
  );
  const directPayments = new Map<string, number>();
  let legacyGroupPayments = 0;
  for (const payment of activePayments) {
    if (payment.allocations?.length) {
      for (const allocation of payment.allocations) {
        if (debtIds.has(allocation.debtId)) directPayments.set(allocation.debtId, (directPayments.get(allocation.debtId) ?? 0) + Math.round(allocation.amount * 100));
      }
    } else if (payment.appliesToTransactionId && debtIds.has(payment.appliesToTransactionId)) {
      directPayments.set(
        payment.appliesToTransactionId,
        (directPayments.get(payment.appliesToTransactionId) ?? 0) +
          Math.round(payment.amount * 100),
      );
    } else {
      legacyGroupPayments += Math.round(payment.amount * 100);
    }
  }

  const paidTransactionIds = new Set<string>();
  const remainingByTransactionId = new Map<string, number>();
  for (const debt of activeDebts) {
    const amountCents = Math.round(debt.amount * 100);
    const rawLinkedCents = directPayments.get(debt.id) ?? 0;
    const linkedCents = Math.min(amountCents, rawLinkedCents);
    legacyGroupPayments += Math.max(0, rawLinkedCents - amountCents);
    const groupCents = Math.min(legacyGroupPayments, amountCents - linkedCents);
    const remainingCents = amountCents - linkedCents - groupCents;
    remainingByTransactionId.set(debt.id, remainingCents / 100);
    if (remainingCents === 0) paidTransactionIds.add(debt.id);
    legacyGroupPayments -= groupCents;
  }

  const totalAmountCents = activeDebts.reduce(
    (sum, debt) => sum + Math.round(debt.amount * 100),
    0,
  );
  const totalPaidCents = activePayments.reduce(
    (sum, payment) => sum + (payment.allocations?.length ? payment.allocations.filter((a) => debtIds.has(a.debtId)).reduce((n, a) => n + Math.round(a.amount * 100), 0) : Math.round(payment.amount * 100)),
    0,
  );
  return {
    totalAmount: totalAmountCents / 100,
    totalPaid: totalPaidCents / 100,
    remaining: Math.max(0, totalAmountCents - totalPaidCents) / 100,
    paidTransactionIds,
    remainingByTransactionId,
  };
}

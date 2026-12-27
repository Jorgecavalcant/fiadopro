interface QueryResult<T> {
  rows: T[];
}

export type TransactionReferenceQuery = (
  sql: string,
  params: unknown[],
) => Promise<QueryResult<Record<string, unknown>>>;

export interface InstallmentLedgerRow {
  id: string;
  amount: number | string;
  installment_number: number | null;
  installment_group_id: string | null;
  applies_to_transaction_id: string | null;
}

export interface InstallmentPaymentState {
  debts: InstallmentLedgerRow[];
  payments: InstallmentLedgerRow[];
  paidTransactionIds: Set<string>;
  remainingByTransactionId: Map<string, number>;
  totalAmount: number;
  totalPaid: number;
  remaining: number;
}

export async function loadInstallmentPaymentState(
  query: TransactionReferenceQuery,
  customerId: string,
  options: { groupId?: string; transactionId?: string; excludePaymentId?: string } = {},
): Promise<InstallmentPaymentState | null> {
  let groupId = options.groupId ?? null;
  let debts: InstallmentLedgerRow[] = [];

  if (groupId) {
    const result = await query(
      `SELECT id, amount, installment_number, installment_group_id, applies_to_transaction_id
         FROM transactions
        WHERE customer_id = $1 AND installment_group_id = $2 AND type = 'DEBT'
          AND status IN ('CONFIRMED', 'PENDING') AND deleted_at IS NULL
        ORDER BY installment_number NULLS LAST, id
        FOR UPDATE`,
      [customerId, groupId],
    );
    debts = result.rows as unknown as InstallmentLedgerRow[];
  } else if (options.transactionId) {
    const target = await query(
      `SELECT id, amount, installment_number, installment_group_id, applies_to_transaction_id
         FROM transactions
        WHERE id = $1 AND customer_id = $2 AND type = 'DEBT'
          AND status IN ('CONFIRMED', 'PENDING') AND deleted_at IS NULL
        FOR UPDATE`,
      [options.transactionId, customerId],
    );
    if (!target.rows[0]) return null;
    const row = target.rows[0] as unknown as InstallmentLedgerRow;
    groupId = row.installment_group_id;
    if (groupId) {
      const group = await query(
        `SELECT id, amount, installment_number, installment_group_id, applies_to_transaction_id
           FROM transactions
          WHERE customer_id = $1 AND installment_group_id = $2 AND type = 'DEBT'
            AND status IN ('CONFIRMED', 'PENDING') AND deleted_at IS NULL
          ORDER BY installment_number NULLS LAST, id
          FOR UPDATE`,
        [customerId, groupId],
      );
      debts = group.rows as unknown as InstallmentLedgerRow[];
    } else {
      debts = [row];
    }
  } else {
    return null;
  }

  const debtIds = debts.map((debt) => debt.id);
  const paymentsResult = debtIds.length
    ? await query(
        `SELECT id, amount, installment_number, installment_group_id, applies_to_transaction_id
           FROM transactions
          WHERE customer_id = $1 AND type = 'PAYMENT'
            AND status IN ('CONFIRMED', 'PENDING') AND deleted_at IS NULL
            AND (applies_to_transaction_id = ANY($2::uuid[])
                 OR (applies_to_transaction_id IS NULL AND $3::uuid IS NOT NULL
                     AND installment_group_id = $3))
            AND ($4::uuid IS NULL OR id <> $4)
         UNION ALL
         SELECT p.id, a.amount, NULL AS installment_number, NULL AS installment_group_id, a.debt_id AS applies_to_transaction_id
           FROM payment_allocations a JOIN transactions p ON p.id = a.payment_id
          WHERE a.debt_id = ANY($2::uuid[]) AND p.customer_id = $1 AND p.type = 'PAYMENT'
            AND p.status IN ('CONFIRMED', 'PENDING') AND p.deleted_at IS NULL
            AND ($4::uuid IS NULL OR p.id <> $4)`,
        [customerId, debtIds, groupId, options.excludePaymentId ?? null],
      )
    : { rows: [] };
  const payments = paymentsResult.rows as unknown as InstallmentLedgerRow[];
  const directPayments = new Map<string, number>();
  let legacyGroupPayments = 0;
  for (const payment of payments) {
    if (payment.applies_to_transaction_id && debtIds.includes(payment.applies_to_transaction_id)) {
      directPayments.set(
        payment.applies_to_transaction_id,
        (directPayments.get(payment.applies_to_transaction_id) ?? 0) + Math.round(Number(payment.amount) * 100),
      );
    } else if (payment.installment_group_id === groupId) {
      legacyGroupPayments += Math.round(Number(payment.amount) * 100);
    }
  }

  const paidTransactionIds = new Set<string>();
  const remainingByTransactionId = new Map<string, number>();
  for (const debt of debts) {
    const amount = Math.round(Number(debt.amount) * 100);
    const rawDirectPaid = directPayments.get(debt.id) ?? 0;
    const directPaid = Math.min(amount, rawDirectPaid);
    legacyGroupPayments += Math.max(0, rawDirectPaid - amount);
    const groupPaid = Math.min(legacyGroupPayments, amount - directPaid);
    const debtRemaining = amount - directPaid - groupPaid;
    remainingByTransactionId.set(debt.id, debtRemaining / 100);
    if (debtRemaining === 0) paidTransactionIds.add(debt.id);
    legacyGroupPayments -= groupPaid;
  }
  const totalAmountCents = debts.reduce((sum, debt) => sum + Math.round(Number(debt.amount) * 100), 0);
  const totalPaidCents = payments.reduce((sum, payment) => sum + Math.round(Number(payment.amount) * 100), 0);
  return {
    debts,
    payments,
    paidTransactionIds,
    remainingByTransactionId,
    totalAmount: totalAmountCents / 100,
    totalPaid: totalPaidCents / 100,
    remaining: Math.max(0, totalAmountCents - totalPaidCents) / 100,
  };
}

import { ApiError } from '../middleware/errorHandler.js';
import { loadInstallmentPaymentState, type TransactionReferenceQuery } from './transactionReferences.js';

export interface Allocation { debtId: string; amount: number }

/** Calculate against locked debts and existing linked payments, in integer cents. */
export async function allocateSelectedDebts(
  query: TransactionReferenceQuery,
  customerId: string,
  ownerId: string,
  selectedIds: string[],
  paymentAmount: number,
): Promise<Allocation[]> {
  if (new Set(selectedIds).size !== selectedIds.length) {
    throw new ApiError(400, 'Há lançamentos repetidos na seleção.', 'INVALID_REFERENCE');
  }
  // Serializes all allocations for this customer, including overlapping installment groups.
  const owner = await query('SELECT id FROM customers WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL FOR UPDATE', [customerId, ownerId]);
  if (!owner.rows.length) throw new ApiError(404, 'Cliente não encontrado', 'CUSTOMER_NOT_FOUND');
  const result = await query(
    `SELECT id, due_date, occurred_at FROM transactions
     WHERE id = ANY($1::uuid[]) AND customer_id = $2 AND owner_user_id = $3
       AND type = 'DEBT' AND status IN ('CONFIRMED', 'PENDING') AND deleted_at IS NULL
     ORDER BY due_date ASC NULLS LAST, occurred_at ASC, id ASC FOR UPDATE`,
    [selectedIds, customerId, ownerId],
  );
  if (result.rows.length !== selectedIds.length) throw new ApiError(400, 'Lançamento de referência inválido.', 'INVALID_REFERENCE');
  const open: Array<{ id: string; cents: number }> = [];
  for (const row of result.rows) {
    const id = String(row.id);
    const state = await loadInstallmentPaymentState(query, customerId, { transactionId: id });
    const cents = Math.round((state?.remainingByTransactionId.get(id) ?? 0) * 100);
    if (cents <= 0) throw new ApiError(409, 'Este lançamento já está pago.', 'INSTALLMENT_ALREADY_PAID');
    open.push({ id, cents });
  }
  let available = Math.round(paymentAmount * 100);
  const allocations: Allocation[] = [];
  for (const debt of open) {
    const cents = Math.min(debt.cents, available);
    if (cents > 0) allocations.push({ debtId: debt.id, amount: cents / 100 });
    available -= cents;
  }
  return allocations;
}

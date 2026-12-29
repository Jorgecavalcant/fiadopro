import { Router, Response, NextFunction, json } from 'express';
import { z } from 'zod';
import { getClient } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { linkCustomer } from '../services/linking.js';
import { assertCanAddCustomers } from '../services/planLimits.js';
import { getUserPlan } from '../services/plans.js';
import {
  activeCustomerWithSamePhone,
  activeCustomerWithSameEmail,
  duplicatePhoneError,
  duplicateEmailError,
} from './customers.js';
import { confirmedBalanceExpr, paymentLeavesCredit } from '../domain/balance.js';
import { RegistrationDataSchema } from '../domain/registrationData.js';
import { loadInstallmentPaymentState } from '../domain/transactionReferences.js';
import { allocateSelectedDebts } from '../domain/paymentAllocation.js';

const router = Router();
// Importação carrega anexos em base64 — limite maior SÓ nesta rota
router.use(json({ limit: '50mb' }));
router.use(requireAuth);

const ImportCustomerSchema = z.object({
  registrationData: RegistrationDataSchema.optional(),
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  phone: z.string().max(30).default(''),
  email: z.string().email().max(255).optional().nullable(),
  pixKey: z.string().max(140).optional().nullable(),
  trusted: z.boolean().optional(),
  overpaymentStrategy: z.enum(['PROFIT', 'RETURN']).optional(),
  notes: z
    .array(z.object({ id: z.string(), text: z.string().max(2000), createdAt: z.number() }))
    .optional(),
  score: z.number().int().min(0).max(1000).optional().nullable(),
  createdAt: z.number().optional(),
});

export const ImportTransactionSchema = z.object({
  id: z.string().uuid(),
  customerId: z.string().uuid(),
  type: z.enum(['DEBT', 'PAYMENT', 'REFUND', 'ABATIMENTO']),
  amount: z.number().positive('Informe um valor maior que zero'),
  /** O lojista já confirmou que o valor a maior vira crédito. Não é coluna. */
  confirmCredit: z.boolean().optional(),
  isInstallmentSettlement: z.boolean().optional(),
  description: z.string().max(2000).default(''),
  timestamp: z.number(),
  dueDate: z.number().optional().nullable(),
  paymentMethod: z.enum(['PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'COMPENSATION']).optional().nullable(),
  attachment: z
    .object({
      data: z.string().max(14 * 1024 * 1024),
      mimeType: z.string().max(100),
      name: z.string().max(255),
    })
    .optional()
    .nullable(),
  status: z.enum(['CONFIRMED', 'PENDING', 'REJECTED', 'CANCELLED']).optional(),
  installmentNumber: z.number().int().positive().optional().nullable(),
  totalInstallments: z.number().int().positive().optional().nullable(),
  installmentGroupId: z.string().uuid().optional().nullable(),
  appliesToTransactionId: z.string().uuid().optional().nullable(),
  selectedDebtIds: z.array(z.string().uuid()).max(500).optional(),
  interestRate: z.number().min(0).max(100).optional().nullable(),
  eventId: z.string().uuid().optional().nullable(),
});

const ImportSchema = z.object({
  customers: z.array(ImportCustomerSchema).max(5000).default([]),
  transactions: z.array(ImportTransactionSchema).max(20000).default([]),
});

/**
 * POST /api/sync/import — migração idempotente do estado localStorage.
 * Upsert por id (ON CONFLICT DO NOTHING): reimportar nunca duplica.
 * Histórico local importa como CONFIRMED (pré-datava o fluxo de aprovação).
 */
router.post('/import', async (req: AuthRequest, res: Response, next: NextFunction) => {
  const plan = await getUserPlan(req.user!.sub);
  const client = await getClient();
  let transactionOpen = false;
  try {
    const body = ImportSchema.parse(req.body);
    const userId = req.user!.sub;
    await client.query('BEGIN');
    transactionOpen = true;
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const incomingIds = [...new Set(body.customers.map((c) => c.id))];
    let already = 0;
    if (incomingIds.length > 0) {
      const found = await client.query(
        `SELECT COUNT(*)::int AS total
           FROM customers
          WHERE owner_user_id = $1 AND id = ANY($2::uuid[])`,
        [userId, incomingIds],
      );
      already = Number(found.rows[0]?.total ?? 0);
    }
    await assertCanAddCustomers(userId, incomingIds.length - already, plan, (sql, params) => client.query(sql, params));
    let customersImported = 0;
    let transactionsImported = 0;
    const rejected: { id: string; code: string; message: string; existingCustomerId?: string }[] =
      [];
    const creditConfirmationRequired: string[] = [];

    for (const c of body.customers) {
      const sameQuery = (sql: string, params?: unknown[]) => client.query(sql, params);
      const duplicateEmail = await activeCustomerWithSameEmail(userId, c.email, c.id, sameQuery);
      if (duplicateEmail) {
        rejected.push({
          id: c.id,
          code: 'DUPLICATE_EMAIL',
          message: duplicateEmailError(duplicateEmail).message,
          existingCustomerId: duplicateEmail.id,
        });
        continue;
      }

      const duplicate = await activeCustomerWithSamePhone(userId, c.phone, c.id, sameQuery);
      if (duplicate) {
        const error = duplicatePhoneError(duplicate);
        rejected.push({
          id: c.id,
          code: 'DUPLICATE_PHONE',
          message: error.message,
          existingCustomerId: duplicate.id,
        });
        continue;
      }
      const r = await client.query(
        `INSERT INTO customers (id, owner_user_id, name, phone, email, pix_key, trusted, overpayment_strategy, notes, score, created_at, registration_data)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, FALSE), COALESCE($8, 'RETURN'), COALESCE($9::jsonb, '[]'::jsonb), $10, COALESCE($11, NOW()), $12::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          c.id,
          userId,
          c.name,
          c.phone,
          c.email ?? null,
          c.pixKey ?? null,
          c.trusted ?? null,
          c.overpaymentStrategy ?? null,
          c.notes ? JSON.stringify(c.notes) : null,
          c.score ?? null,
          c.createdAt ? new Date(c.createdAt) : null,
          c.registrationData ? JSON.stringify(c.registrationData) : null,
        ],
      );
      customersImported += r.rowCount ?? 0;
    }

    const ownedIds = new Set<string>(
      (await client.query(`SELECT id FROM customers WHERE owner_user_id = $1 AND deleted_at IS NULL`, [userId])).rows.map(
        (r: { id: string }) => r.id,
      ),
    );

    const lockCustomerIds = [...new Set(body.transactions.map((t) => t.customerId).filter((id) => ownedIds.has(id)))].sort();
    if (lockCustomerIds.length) {
      await client.query('SELECT id FROM customers WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE', [lockCustomerIds]);
    }
    for (const t of body.transactions) {
      if (!ownedIds.has(t.customerId)) continue; // nunca importar contra cliente de outro dono
      if (t.type === 'PAYMENT' && (t.appliesToTransactionId || t.installmentGroupId || t.selectedDebtIds?.length)) {
        await client.query('SELECT id FROM customers WHERE id = $1 AND owner_user_id = $2 FOR UPDATE', [t.customerId, userId]);
      }
      const selectedIds = t.selectedDebtIds ?? [];
      let allocations: Awaited<ReturnType<typeof allocateSelectedDebts>> = [];
      if (selectedIds.length) {
        if (t.type !== 'PAYMENT' || t.appliesToTransactionId || t.installmentGroupId || Math.round(t.amount * 100) < 1 || Math.abs(t.amount * 100 - Math.round(t.amount * 100)) > 1e-7) {
          rejected.push({ id: t.id, code: 'INVALID_REFERENCE', message: 'Referência de pagamento inválida.' });
          continue;
        }
        const existing = await client.query('SELECT customer_id, type, amount, selected_debt_ids FROM transactions WHERE id = $1', [t.id]);
        if (existing.rows.length) {
          const row = existing.rows[0];
          const same = row.customer_id === t.customerId && row.type === 'PAYMENT' && Math.round(Number(row.amount) * 100) === Math.round(t.amount * 100)
            && JSON.stringify([...(row.selected_debt_ids ?? [])].sort()) === JSON.stringify([...selectedIds].sort());
          if (!same) rejected.push({ id: t.id, code: 'ALREADY_EXISTS', message: 'ID de lançamento já usado.' });
          continue;
        }
        try {
          allocations = await allocateSelectedDebts((sql, params) => client.query(sql, params), t.customerId, userId, selectedIds, t.amount);
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          rejected.push({ id: t.id, code: error.code ?? 'INVALID_REFERENCE', message: error.message });
          continue;
        }
      }
      if (
        t.isInstallmentSettlement &&
        (t.type !== 'PAYMENT' || !t.installmentGroupId || t.appliesToTransactionId)
      ) {
        rejected.push({
          id: t.id,
          code: 'INVALID_REFERENCE',
          message: 'A quitação não foi importada porque a referência do empréstimo é inválida.',
        });
        continue;
      }
      if (t.type === 'PAYMENT' && (t.appliesToTransactionId || t.installmentGroupId)) {
        const state = await loadInstallmentPaymentState(
          (sql, params) => client.query(sql, params),
          t.customerId,
          {
            transactionId: t.appliesToTransactionId ?? undefined,
            groupId: t.installmentGroupId ?? undefined,
            excludePaymentId: t.id,
          },
        );
        if (
          !state ||
          (t.appliesToTransactionId && !state.debts.some(
            (debt) => debt.id === t.appliesToTransactionId &&
              (!t.installmentGroupId || debt.installment_group_id === t.installmentGroupId),
          ))
        ) {
          rejected.push({
            id: t.id,
            code: 'INVALID_REFERENCE',
            message: 'O pagamento não foi importado porque a dívida vinculada não pertence a este cliente.',
          });
          continue;
        }
        if (
          t.isInstallmentSettlement &&
          (!t.installmentGroupId || t.appliesToTransactionId ||
            Math.round(t.amount * 100) !== Math.round(state.remaining * 100))
        ) {
          rejected.push({
            id: t.id,
            code: 'INVALID_SETTLEMENT_AMOUNT',
            message: 'A quitação não foi importada porque o valor precisa corresponder ao saldo total do empréstimo.',
          });
          continue;
        }
        if (
          t.installmentGroupId &&
          Math.round(t.amount * 100) > Math.round(state.remaining * 100)
        ) {
          rejected.push({
            id: t.id,
            code: 'INSTALLMENT_AMOUNT_EXCEEDS_BALANCE',
            message: 'O pagamento não foi importado porque o valor excede o saldo restante deste empréstimo.',
          });
          continue;
        }
        if (t.appliesToTransactionId) {
          const installmentRemaining = state.remainingByTransactionId.get(t.appliesToTransactionId);
          if (installmentRemaining === undefined || Math.round(t.amount * 100) > Math.round(installmentRemaining * 100)) {
            rejected.push({
              id: t.id,
              code: 'INSTALLMENT_AMOUNT_EXCEEDS_BALANCE',
              message: 'O pagamento não foi importado porque o valor alocado excede o saldo aberto da parcela.',
            });
            continue;
          }
        }
        if (
          (t.appliesToTransactionId && state.paidTransactionIds.has(t.appliesToTransactionId)) ||
          (!t.appliesToTransactionId && state.remaining <= 0)
        ) {
          rejected.push({
            id: t.id,
            code: 'INSTALLMENT_ALREADY_PAID',
            message: 'O pagamento não foi importado porque a parcela já está paga.',
          });
          continue;
        }
      }
      if (t.type === 'PAYMENT' && selectedIds.length && allocations.reduce((sum, allocation) => sum + Math.round(allocation.amount * 100), 0) < Math.round(t.amount * 100)) {
        rejected.push({ id: t.id, code: 'ALLOCATION_EXCEEDS_BALANCE', message: 'O valor do pagamento excede o saldo aberto dos fiados selecionados.' });
        continue;
      }
      if (t.type === 'PAYMENT') {
        const bal = await client.query(
          `SELECT ${confirmedBalanceExpr()} AS balance
             FROM transactions
            WHERE customer_id = $1 AND deleted_at IS NULL`,
          [t.customerId],
        );
        const rawBalance = bal.rows[0]?.balance ?? 0;
        const balance = typeof rawBalance === 'number' ? rawBalance : Number(rawBalance);
        const unallocatedCents = selectedIds.length
          ? Math.round(t.amount * 100) - allocations.reduce((sum, allocation) => sum + Math.round(allocation.amount * 100), 0)
          : 0;
        if ((paymentLeavesCredit(balance, t.amount) || unallocatedCents > 0) && t.confirmCredit !== true) {
          creditConfirmationRequired.push(t.id);
          continue;
        }
      }
      const r = await client.query(
        `WITH imported AS (
         INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description,
                                   occurred_at, due_date, payment_method, attachment,
                                   installment_number, total_installments, installment_group_id, interest_rate,
                                   applies_to_transaction_id, event_id, selected_debt_ids)
         VALUES ($1, $2, $3, $3, $4, 'CONFIRMED', $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15, $16, $17::uuid[])
         ON CONFLICT (id) DO NOTHING
         RETURNING id, created_by_user_id
       ), logged AS (
         INSERT INTO transaction_events (transaction_id, actor_user_id, action)
         SELECT id, created_by_user_id, 'CREATED' FROM imported
         RETURNING transaction_id
       ) SELECT transaction_id FROM logged`,
        [
          t.id,
          t.customerId,
          userId,
          t.type,
          t.amount,
          t.description,
          new Date(t.timestamp),
          t.dueDate ? new Date(t.dueDate) : null,
          t.paymentMethod ?? null,
          t.attachment ? JSON.stringify(t.attachment) : null,
          t.installmentNumber ?? null,
          t.totalInstallments ?? null,
          t.installmentGroupId ?? null,
          t.interestRate ?? null,
          t.appliesToTransactionId ?? null,
          t.eventId ?? null,
          selectedIds.length ? selectedIds : null,
        ],
      );
      if (r.rowCount) for (const allocation of allocations) {
        await client.query('INSERT INTO payment_allocations (payment_id, debt_id, amount) VALUES ($1, $2, $3)', [t.id, allocation.debtId, allocation.amount]);
      }
      transactionsImported += r.rowCount ?? 0;
    }

    await client.query('COMMIT');
    transactionOpen = false;

    // Vínculo dos clientes recém-importados (best-effort, não bloqueia a resposta)
    for (const c of body.customers) {
      try {
        await linkCustomer(c.id);
      } catch {
        /* revínculo posterior cobre */
      }
    }

    res.json({
      success: true,
      customersImported,
      transactionsImported,
      rejected,
      creditConfirmationRequired,
    });
  } catch (err) {
    if (transactionOpen) await client.query('ROLLBACK').catch(() => undefined);
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  } finally { client.release(); }
});

export default router;

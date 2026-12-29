import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getClient, query } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ACCOUNT_CLOSED_TX_MESSAGE } from '../services/accountAccess.js';
import { getUserPlan, maxReportMonths } from '../services/plans.js';
import { reportMonthsAllowed } from '../services/planLimits.js';
import { confirmedBalanceExpr, paymentLeavesCredit } from '../domain/balance.js';
import { loadInstallmentPaymentState } from '../domain/transactionReferences.js';
import { allocateSelectedDebts } from '../domain/paymentAllocation.js';

export { paymentLeavesCredit };

const router = Router();
router.use(requireAuth);

// Base64 de 10MB ≈ 13,7MB de texto
const MAX_ATTACHMENT_BASE64 = 14 * 1024 * 1024;
const ALLOWED_ATTACHMENT_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const AttachmentSchema = z.object({
  data: z.string().min(1).max(MAX_ATTACHMENT_BASE64, 'Anexo excede o limite de 10MB'),
  mimeType: z
    .string()
    .refine((m) => ALLOWED_ATTACHMENT_MIMES.includes(m), 'Tipo de anexo não suportado'),
  name: z.string().max(255),
});

export const CREDIT_CONFIRM_MESSAGE =
  'Esse pagamento é maior que a dívida e vira crédito. Confirme para continuar.';

export const TransactionSchema = z.object({
  id: z.string().uuid().optional(),
  customer_id: z.string().uuid(),
  type: z.enum(['DEBT', 'PAYMENT', 'REFUND', 'ABATIMENTO']),
  amount: z.number().positive('Informe um valor maior que zero'),
  /** O lojista confirmou que o valor a maior vira crédito. Não é coluna. */
  confirmCredit: z.boolean().optional(),
  /** Indica que o pagamento quita integralmente um grupo de parcelas. Não é coluna. */
  isInstallmentSettlement: z.boolean().optional(),
  description: z.string().max(2000).default(''),
  occurred_at: z.union([z.number(), z.string()]).optional(),
  due_date: z.union([z.number(), z.string()]).optional().nullable(),
  payment_method: z
    .enum(['PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'COMPENSATION'])
    .optional()
    .nullable(),
  attachment: AttachmentSchema.optional().nullable(),
  installment_number: z.number().int().positive().optional().nullable(),
  total_installments: z.number().int().positive().optional().nullable(),
  installment_group_id: z.string().uuid().optional().nullable(),
  interest_rate: z.number().min(0).max(100).optional().nullable(),
  event_id: z.string().uuid().optional().nullable(),
  // Referência opcional a um lançamento específico (ex.: pagamento contra
  // uma dívida pontual). Ausente = pagamento avulso contra o saldo total.
  applies_to_transaction_id: z.string().uuid().optional().nullable(),
  selected_debt_ids: z.array(z.string().uuid()).max(500).optional(),
});

const toDate = (v: number | string | null | undefined): Date | null => {
  if (v === null || v === undefined) return null;
  const d = typeof v === 'number' ? new Date(v) : new Date(v);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Data inválida', 'INVALID_DATE');
  return d;
};

const LOCK_TRANSACTION_CUSTOMER = `locked_customer AS MATERIALIZED (
  SELECT c.id FROM customers c JOIN transactions t ON t.customer_id = c.id
   WHERE t.id = $1 FOR UPDATE OF c
)`;

const TX_COLUMNS = `id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description,
  occurred_at, due_date, payment_method, attachment, installment_number,
  total_installments, installment_group_id, interest_rate, applies_to_transaction_id,
  event_id, created_at, updated_at`;

// GET /api/transactions?customer_id= — launches owned by or shared with the caller.
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const params: unknown[] = [req.user!.sub];
    let where = `t.deleted_at IS NULL AND (t.owner_user_id = $1 OR EXISTS (
      SELECT 1 FROM customers c
       WHERE c.id = t.customer_id AND c.linked_user_id = $1 AND c.deleted_at IS NULL
    ))`;
    if (req.query.customer_id) {
      params.push(String(req.query.customer_id));
      where += ` AND t.customer_id = $${params.length}`;
    }
    if (req.query.cursor_time !== undefined || req.query.cursor_id !== undefined) {
      const cursorTime = z.string().datetime({ offset: true }).safeParse(req.query.cursor_time);
      const cursorId = z.string().uuid().safeParse(req.query.cursor_id);
      if (!cursorTime.success || !cursorId.success) return next(new ApiError(400, 'Cursor de lançamentos inválido.', 'VALIDATION_ERROR'));
      params.push(cursorTime.data, cursorId.data);
      where += ` AND (t.occurred_at, t.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`;
    }
    if (req.query.months !== undefined) {
      const months = Number(req.query.months);
      if (!Number.isInteger(months) || months < 1 || months > 120) {
        return next(
          new ApiError(400, 'Informe a janela do relatório em meses.', 'VALIDATION_ERROR'),
        );
      }
      const plan = await getUserPlan(req.user!.sub);
      if (!reportMonthsAllowed(plan, months)) {
        const allowed = maxReportMonths(plan);
        return next(
          new ApiError(403, `Seu plano mostra relatórios de até ${allowed} meses.`, 'PLAN_LIMIT'),
        );
      }
      params.push(months);
      where += ` AND t.occurred_at >= NOW() - ($${params.length}::int * INTERVAL '1 month')`;
    }
    const result = await query(
      `SELECT t.*, to_char(t.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,
              COALESCE((SELECT json_agg(json_build_object('debtId', a.debt_id, 'amount', a.amount)) FROM payment_allocations a WHERE a.payment_id = t.id), '[]'::json) AS allocations
         FROM transactions t WHERE ${where} ORDER BY t.occurred_at DESC, t.id DESC LIMIT 2001`,
      params,
    );
    const balances = await query(
      `SELECT c.id AS customer_id, ${confirmedBalanceExpr('t.')} AS balance
         FROM customers c
         LEFT JOIN transactions t ON t.customer_id = c.id
        WHERE (c.owner_user_id = $1 OR c.linked_user_id = $1) AND c.deleted_at IS NULL
        GROUP BY c.id`,
      [req.user!.sub],
    );
    const rows = result.rows.slice(0, 2000);
    const last = rows[rows.length - 1];
    const next_cursor = result.rows.length > 2000 && last ? { time: last.cursor_time, id: last.id } : null;
    res.json({ success: true, transactions: rows, total: rows.length, balances: balances.rows, next_cursor });
  } catch (err) {
    next(err);
  }
});


// POST /api/transactions — dono lança contra seu cliente; cliente VINCULADO
// (a contraparte) também pode lançar um pagamento contra si mesmo (nunca
// DEBT). Contra cliente vinculado, sempre nasce PENDING — exige aprovação
// de quem NÃO criou (dono aprova pagamento do devedor, devedor aprova
// dívida/lançamento do dono).
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  let client: Awaited<ReturnType<typeof getClient>> | null = null;
  let transactionOpen = false;
  const fail = async (err: ApiError) => {
    if (transactionOpen && client) {
      await Promise.resolve(client.query('ROLLBACK')).catch(() => undefined);
      transactionOpen = false;
    }
    return next(err);
  };
  try {
    const body = TransactionSchema.parse(req.body);
    const selectedIds = body.selected_debt_ids ?? [];
    if (selectedIds.length && (Math.round(body.amount * 100) < 1 || Math.abs(body.amount * 100 - Math.round(body.amount * 100)) > 1e-7)) {
      return next(new ApiError(400, 'Informe um valor válido em centavos.', 'VALIDATION_ERROR'));
    }
    if (selectedIds.length && (body.type !== 'PAYMENT' || body.applies_to_transaction_id || body.installment_group_id)) {
      return next(new ApiError(400, 'Referência de pagamento inválida.', 'INVALID_REFERENCE'));
    }
    if (body.applies_to_transaction_id && body.type !== 'PAYMENT') {
      return next(new ApiError(400, 'A referência da parcela só pode ser usada em um pagamento.', 'INVALID_REFERENCE'));
    }
    if (
      body.isInstallmentSettlement &&
      (body.type !== 'PAYMENT' || !body.installment_group_id || body.applies_to_transaction_id)
    ) {
      return next(new ApiError(400, 'Referência de quitação inválida.', 'INVALID_REFERENCE'));
    }
    const isPayment = body.type === 'PAYMENT';
    const runQuery = (sql: string, params?: unknown[]) =>
      client ? client.query(sql, params) : query(sql, params);

    const customer = await query(
      `SELECT c.id, c.owner_user_id, c.linked_user_id, c.is_active,
              EXISTS (
                SELECT 1 FROM users u
                 WHERE u.id = c.owner_user_id
                   AND u.deleted_at IS NOT NULL
                   AND u.purge_completed_at IS NULL
              ) AS owner_closed,
              EXISTS (
                SELECT 1 FROM users u
                 WHERE u.id = c.linked_user_id
                   AND u.deleted_at IS NOT NULL
                   AND u.purge_completed_at IS NULL
              ) AS linked_closed
         FROM customers c
        WHERE c.id = $1 AND c.deleted_at IS NULL`,
      [body.customer_id],
    );
    if (!customer.rows[0])
      return fail(new ApiError(404, 'Cliente não encontrado', 'CUSTOMER_NOT_FOUND'));
    let c = customer.rows[0];

    let isOwner = c.owner_user_id === req.user!.sub;
    let isLinkedCounterpart = c.linked_user_id === req.user!.sub;
    if (!isOwner && !isLinkedCounterpart) {
      return fail(new ApiError(404, 'Cliente não encontrado', 'CUSTOMER_NOT_FOUND'));
    }
    if (c.is_active === false) {
      return fail(new ApiError(409, 'Este cliente está inativo. Reative-o para registrar novos lançamentos.', 'INACTIVE_CUSTOMER'));
    }
    if (c.owner_closed === true || c.linked_closed === true) {
      return fail(new ApiError(409, ACCOUNT_CLOSED_TX_MESSAGE, 'ACCOUNT_CLOSED'));
    }
    if (isLinkedCounterpart && body.type !== 'PAYMENT') {
      return fail(
        new ApiError(
          400,
          'Você não pode lançar uma dívida contra o comerciante — apenas pagamentos',
          'INVALID_TYPE_FOR_COUNTERPART',
        ),
      );
    }
    if (isPayment) {
      client = await getClient();
      await client.query('BEGIN');
      transactionOpen = true;
      await client.query('SELECT id FROM customers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [body.customer_id]);
      const lockedCustomer = await client.query(
        `SELECT c.id, c.owner_user_id, c.linked_user_id, c.is_active,
                EXISTS (
                  SELECT 1 FROM users u
                   WHERE u.id = c.owner_user_id
                     AND u.deleted_at IS NOT NULL
                     AND u.purge_completed_at IS NULL
                ) AS owner_closed,
                EXISTS (
                  SELECT 1 FROM users u
                   WHERE u.id = c.linked_user_id
                     AND u.deleted_at IS NOT NULL
                     AND u.purge_completed_at IS NULL
                ) AS linked_closed
           FROM customers c
          WHERE c.id = $1 AND c.deleted_at IS NULL`,
        [body.customer_id],
      );
      if (!lockedCustomer.rows[0]) return fail(new ApiError(404, 'Cliente não encontrado', 'CUSTOMER_NOT_FOUND'));
      c = lockedCustomer.rows[0];
      isOwner = c.owner_user_id === req.user!.sub;
      isLinkedCounterpart = c.linked_user_id === req.user!.sub;
      if (!isOwner && !isLinkedCounterpart) return fail(new ApiError(404, 'Cliente não encontrado', 'CUSTOMER_NOT_FOUND'));
      if (c.is_active === false) {
        return fail(new ApiError(409, 'Este cliente está inativo. Reative-o para registrar novos lançamentos.', 'INACTIVE_CUSTOMER'));
      }
      if (c.owner_closed === true || c.linked_closed === true) {
        return fail(new ApiError(409, ACCOUNT_CLOSED_TX_MESSAGE, 'ACCOUNT_CLOSED'));
      }
    }
    const hasInstallmentReference = isPayment &&
      Boolean(body.applies_to_transaction_id || body.installment_group_id || selectedIds.length);
    if (body.id && selectedIds.length) {
      const existing = await runQuery('SELECT * FROM transactions WHERE id = $1 AND customer_id = $2', [body.id, body.customer_id]);
      const row = existing.rows[0];
      if (row) {
        const same = row.type === 'PAYMENT' && Math.round(Number(row.amount) * 100) === Math.round(body.amount * 100)
          && JSON.stringify([...(row.selected_debt_ids ?? [])].sort()) === JSON.stringify([...selectedIds].sort());
        if (!same) return fail(new ApiError(409, 'ID de lançamento já usado.', 'ALREADY_EXISTS'));
        const linked = await runQuery('SELECT debt_id AS "debtId", amount FROM payment_allocations WHERE payment_id = $1', [row.id]);
        const balance = await runQuery(`SELECT ${confirmedBalanceExpr()} AS balance FROM transactions WHERE customer_id = $1`, [body.customer_id]);
        await client!.query('COMMIT'); transactionOpen = false;
        return res.status(200).json({ success: true, balance: balance.rows[0]?.balance, transaction: { ...row, allocations: linked.rows } });
      }
    }
    const allocations = selectedIds.length
      ? await allocateSelectedDebts((sql, params) => runQuery(sql, params), body.customer_id, c.owner_user_id, selectedIds, body.amount)
      : [];
    if (selectedIds.length && allocations.reduce((sum, allocation) => sum + Math.round(allocation.amount * 100), 0) < Math.round(body.amount * 100)) {
      return fail(new ApiError(409, 'O valor do pagamento excede o saldo aberto dos fiados selecionados.', 'ALLOCATION_EXCEEDS_BALANCE'));
    }

    if (body.applies_to_transaction_id || (body.type === 'PAYMENT' && body.installment_group_id)) {
      const state = await loadInstallmentPaymentState(
        (sql, params) => runQuery(sql, params),
        body.customer_id,
        {
          groupId: body.installment_group_id ?? undefined,
          transactionId: body.applies_to_transaction_id ?? undefined,
          excludePaymentId: body.id,
        },
      );
      const targetIsInGroup = !body.applies_to_transaction_id || state?.debts.some(
        (debt) => debt.id === body.applies_to_transaction_id &&
          (!body.installment_group_id || debt.installment_group_id === body.installment_group_id),
      );
      if (!state || !targetIsInGroup) {
        return fail(new ApiError(400, 'Lançamento de referência inválido', 'INVALID_REFERENCE'));
      }
      if (
        (body.applies_to_transaction_id && state.paidTransactionIds.has(body.applies_to_transaction_id)) ||
        (!body.applies_to_transaction_id && state.remaining <= 0)
      ) {
        return fail(new ApiError(409, 'Esta parcela já está paga.', 'INSTALLMENT_ALREADY_PAID'));
      }
      if (
        body.isInstallmentSettlement &&
        (!body.installment_group_id || body.applies_to_transaction_id ||
        Math.round(body.amount * 100) !== Math.round(state.remaining * 100)
        )
      ) {
        return fail(new ApiError(400, 'A quitação deve corresponder ao saldo total do empréstimo.', 'INVALID_SETTLEMENT_AMOUNT'));
      }
      if (
        body.type === 'PAYMENT' && body.installment_group_id &&
        Math.round(body.amount * 100) > Math.round(state.remaining * 100)
      ) {
        return fail(new ApiError(409, 'O valor excede o saldo restante deste empréstimo.', 'INSTALLMENT_AMOUNT_EXCEEDS_BALANCE'));
      }
      if (body.applies_to_transaction_id) {
        const installmentRemaining = state.remainingByTransactionId.get(body.applies_to_transaction_id);
        if (installmentRemaining === undefined || Math.round(body.amount * 100) > Math.round(installmentRemaining * 100)) {
          return fail(new ApiError(409, 'O valor alocado excede o saldo aberto desta parcela.', 'INSTALLMENT_AMOUNT_EXCEEDS_BALANCE'));
        }
      }
    }

    if (body.id && hasInstallmentReference) {
      const existing = await runQuery(
        `SELECT ${TX_COLUMNS} FROM transactions WHERE id = $1 AND customer_id = $2`,
        [body.id, body.customer_id],
      );
      const row = existing.rows[0];
      if (row) {
        const sameIntent =
          row.type === body.type &&
          Math.round(Number(row.amount) * 100) === Math.round(body.amount * 100) &&
          row.installment_group_id === (body.installment_group_id ?? null) &&
          row.applies_to_transaction_id === (body.applies_to_transaction_id ?? null);
        if (!sameIntent) return fail(new ApiError(409, 'ID de lançamento já usado.', 'ALREADY_EXISTS'));
        if (transactionOpen && client) {
          await client.query('COMMIT');
          transactionOpen = false;
        }
        return res.status(200).json({ success: true, transaction: row });
      }
    }

    if (body.type === 'PAYMENT') {
      const bal = await runQuery(
        `SELECT ${confirmedBalanceExpr()} AS balance
           FROM transactions
          WHERE customer_id = $1 AND deleted_at IS NULL`,
        [body.customer_id],
      );
      const rawBalance = bal.rows[0]?.balance ?? 0;
      const balance = typeof rawBalance === 'number' ? rawBalance : Number(rawBalance);
      const unallocatedCents = selectedIds.length
        ? Math.round(body.amount * 100) - allocations.reduce((sum, allocation) => sum + Math.round(allocation.amount * 100), 0)
        : 0;
      if ((paymentLeavesCredit(balance, body.amount) || unallocatedCents > 0) && body.confirmCredit !== true) {
        if (transactionOpen && client) {
          await client.query('ROLLBACK');
          transactionOpen = false;
        }
        return fail(new ApiError(409, CREDIT_CONFIRM_MESSAGE, 'CREDIT_CONFIRMATION_REQUIRED'));
      }
    }

    // Sempre PENDING quando há vínculo — a outra parte precisa aprovar.
    const status = c.linked_user_id ? 'PENDING' : 'CONFIRMED';
    const result = await runQuery(
      `WITH inserted AS (
       INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description,
                                 occurred_at, due_date, payment_method, attachment,
                                 installment_number, total_installments, installment_group_id, interest_rate,
                                 applies_to_transaction_id, event_id, selected_debt_ids)
       VALUES (COALESCE($1::uuid, uuid_generate_v4()), $2, $3, $4, $5, $6, $7, $8,
               COALESCE($9, NOW()), $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18, $20::uuid[])
       ON CONFLICT (id) DO NOTHING
       RETURNING ${TX_COLUMNS}
      ), logged AS (
        INSERT INTO transaction_events (transaction_id, actor_user_id, action)
        SELECT id, $19, 'CREATED' FROM inserted
        RETURNING transaction_id
      )
      SELECT inserted.* FROM inserted JOIN logged ON logged.transaction_id = inserted.id`,
      [
        body.id ?? null,
        body.customer_id,
        c.owner_user_id,
        req.user!.sub,
        body.type,
        status,
        body.amount,
        body.description,
        toDate(body.occurred_at),
        toDate(body.due_date),
        body.payment_method ?? null,
        body.attachment ? JSON.stringify(body.attachment) : null,
        body.installment_number ?? null,
        body.total_installments ?? null,
        body.installment_group_id ?? null,
        body.interest_rate ?? null,
        body.applies_to_transaction_id ?? null,
        body.event_id ?? null,
        req.user!.sub,
        selectedIds.length ? selectedIds : null,
      ],
    );
    if (!result.rows[0]) {
      if (body.id) {
        const existing = await runQuery(
          `SELECT ${TX_COLUMNS} FROM transactions WHERE id = $1 AND customer_id = $2`,
          [body.id, body.customer_id],
        );
        const row = existing.rows[0];
        const sameIntent = row &&
          row.type === body.type &&
          Math.round(Number(row.amount) * 100) === Math.round(body.amount * 100) &&
          row.installment_group_id === (body.installment_group_id ?? null) &&
          row.applies_to_transaction_id === (body.applies_to_transaction_id ?? null);
        if (sameIntent) {
          if (transactionOpen && client) {
            await client.query('COMMIT');
            transactionOpen = false;
          }
          return res.status(200).json({ success: true, transaction: row });
        }
      }
      return fail(new ApiError(409, 'Lançamento já existe', 'ALREADY_EXISTS'));
    }
    for (const allocation of allocations) {
      await runQuery('INSERT INTO payment_allocations (payment_id, debt_id, amount) VALUES ($1, $2, $3)', [result.rows[0].id, allocation.debtId, allocation.amount]);
    }
    const updatedBalance = selectedIds.length ? await runQuery(`SELECT ${confirmedBalanceExpr()} AS balance FROM transactions WHERE customer_id = $1`, [body.customer_id]) : null;
    if (transactionOpen && client) {
      await client.query('COMMIT');
      transactionOpen = false;
    }
    res.status(201).json({ success: true, ...(updatedBalance ? { balance: updatedBalance.rows[0]?.balance } : {}), transaction: { ...result.rows[0], selected_debt_ids: selectedIds, allocations } });
  } catch (err) {
    if (transactionOpen && client) await Promise.resolve(client.query('ROLLBACK')).catch(() => undefined);
    transactionOpen = false;
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  } finally {
    if (transactionOpen && client) await Promise.resolve(client.query('ROLLBACK')).catch(() => undefined);
    client?.release();
  }
});

// PATCH /api/transactions/:id — edição pelo dono; cliente vinculado → volta a PENDING
router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  let client: Awaited<ReturnType<typeof getClient>> | null = null;
  let transactionOpen = false;
  const fail = async (err: ApiError) => {
    if (transactionOpen && client) {
      await Promise.resolve(client.query('ROLLBACK')).catch(() => undefined);
      transactionOpen = false;
    }
    return next(err);
  };
  try {
    client = await getClient();
    await client.query('BEGIN');
    transactionOpen = true;
    await client.query(
      `SELECT c.id
         FROM transactions t
         JOIN customers c ON c.id = t.customer_id
        WHERE t.id = $1 AND t.owner_user_id = $2 AND t.deleted_at IS NULL
        FOR UPDATE OF c`,
      [req.params.id, req.user!.sub],
    );
    const parsed = TransactionSchema.partial()
      .omit({ id: true, customer_id: true, isInstallmentSettlement: true, selected_debt_ids: true })
      .parse(req.body);
    const confirmCredit = parsed.confirmCredit === true;
    const body = { ...parsed };
    delete body.confirmCredit;
    const fields = Object.entries(body).filter(([, v]) => v !== undefined);
    if (fields.length === 0)
      return fail(new ApiError(400, 'Nenhum campo para atualizar', 'EMPTY_UPDATE'));

    const own = await client.query(
      `SELECT t.id, t.type, t.amount, t.customer_id, t.status, t.installment_group_id,
              t.applies_to_transaction_id, t.selected_debt_ids, c.linked_user_id
         FROM transactions t
        JOIN customers c ON c.id = t.customer_id
       WHERE t.id = $1 AND t.owner_user_id = $2 AND t.deleted_at IS NULL
       FOR UPDATE OF t`,
      [req.params.id, req.user!.sub],
    );
    if (!own.rows[0]) return fail(new ApiError(404, 'Lançamento não encontrado', 'NOT_FOUND'));
    const nextType = body.type ?? own.rows[0].type;
    if (own.rows[0].type !== 'PAYMENT' && nextType !== 'PAYMENT') {
      await client.query('COMMIT');
      transactionOpen = false;
      client.release();
      client = null;
    }
    if (own.rows[0].status === 'REJECTED' && own.rows[0].selected_debt_ids?.length) {
      return fail(new ApiError(409, 'Registre outro pagamento para selecionar novamente os lançamentos em aberto.', 'INSTALLMENT_PAYMENT_IMMUTABLE'));
    }

    const hasInstallmentReference = Boolean(
      own.rows[0].installment_group_id || own.rows[0].applies_to_transaction_id || own.rows[0].selected_debt_ids?.length,
    );
    const referenceChanged =
      (body.installment_group_id !== undefined &&
        body.installment_group_id !== (own.rows[0].installment_group_id ?? null)) ||
      (body.applies_to_transaction_id !== undefined &&
        body.applies_to_transaction_id !== (own.rows[0].applies_to_transaction_id ?? null));
    if (referenceChanged) {
      return fail(new ApiError(409, 'O vínculo de parcela não pode ser alterado em um lançamento existente.', 'INSTALLMENT_PAYMENT_IMMUTABLE'));
    }
    if (
      hasInstallmentReference &&
      ((body.amount !== undefined &&
        Math.round(body.amount * 100) !== Math.round(Number(own.rows[0].amount) * 100)) ||
        (body.type !== undefined && body.type !== own.rows[0].type))
    ) {
      return fail(new ApiError(409, 'O valor ou tipo deste lançamento de parcelas não pode ser alterado. Cancele e registre outro pagamento.', 'INSTALLMENT_PAYMENT_IMMUTABLE'));
    }

    const nextAmount = body.amount ?? Number(own.rows[0].amount);
    if (nextType === 'PAYMENT' && body.amount !== undefined) {
      const bal = await client!.query(
        `SELECT ${confirmedBalanceExpr()} AS balance
           FROM transactions
          WHERE customer_id = $1 AND id <> $2 AND deleted_at IS NULL`,
        [own.rows[0].customer_id, req.params.id],
      );
      const rawBalance = bal.rows[0]?.balance ?? 0;
      const balance = typeof rawBalance === 'number' ? rawBalance : Number(rawBalance);
      if (paymentLeavesCredit(balance, Number(nextAmount)) && !confirmCredit) {
        return fail(new ApiError(409, CREDIT_CONFIRM_MESSAGE, 'CREDIT_CONFIRMATION_REQUIRED'));
      }
    }

    const setParts: string[] = [];
    const values: unknown[] = [];
    for (const [k, v] of fields) {
      if (k === 'occurred_at' || k === 'due_date') {
        values.push(toDate(v as number | string | null));
      } else if (k === 'attachment') {
        values.push(v ? JSON.stringify(v) : null);
      } else {
        values.push(v);
      }
      setParts.push(
        k === 'attachment' ? `${k} = $${values.length + 2}::jsonb` : `${k} = $${values.length + 2}`,
      );
    }
    // Cliente vinculado: alteração exige nova aprovação
    if (own.rows[0].linked_user_id) setParts.push(`status = 'PENDING'`);

    const updateSql = `UPDATE transactions SET ${setParts.join(', ')}
        WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL
          AND customer_id IN (SELECT id FROM locked_customer)
        RETURNING ${TX_COLUMNS}`;
    const sql = own.rows[0].linked_user_id
      ? `WITH ${LOCK_TRANSACTION_CUSTOMER}, changed AS (${updateSql}), logged AS (
           INSERT INTO transaction_events (transaction_id, actor_user_id, action, note)
           SELECT id, $2, 'RESENT', 'Editado pelo dono' FROM changed
           RETURNING transaction_id
         ) SELECT changed.* FROM changed`
      : `WITH ${LOCK_TRANSACTION_CUSTOMER} ${updateSql}`;
    const result = client
      ? await client.query(sql, [req.params.id, req.user!.sub, ...values])
      : await query(sql, [req.params.id, req.user!.sub, ...values]);
    if (transactionOpen) {
      await client!.query('COMMIT');
      transactionOpen = false;
    }
    res.json({ success: true, transaction: result.rows[0] });
  } catch (err) {
    if (transactionOpen && client) await Promise.resolve(client.query('ROLLBACK')).catch(() => undefined);
    transactionOpen = false;
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  } finally {
    if (transactionOpen && client) await Promise.resolve(client.query('ROLLBACK')).catch(() => undefined);
    client?.release();
  }
});

const DecisionSchema = z.object({ note: z.string().max(500).optional() });

// POST /api/transactions/:id/approve — só o usuário vinculado
router.post('/:id/approve', decision('APPROVED', 'CONFIRMED'));
// POST /api/transactions/:id/reject — só o usuário vinculado
router.post('/:id/reject', decision('REJECTED', 'REJECTED'));

// Quem aprova/recusa é sempre "a outra parte" em relação a quem criou:
// dono criou (DEBT/pagamento contra o cliente) → aprova o vinculado;
// vinculado criou (pagamento contra si mesmo) → aprova o dono.
function decision(action: 'APPROVED' | 'REJECTED', newStatus: 'CONFIRMED' | 'REJECTED') {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = DecisionSchema.parse(req.body ?? {});
      const note = body.note?.trim();
      if (action === 'REJECTED' && !note) {
        return next(new ApiError(400, 'Informe o motivo da recusa', 'REJECTION_NOTE_REQUIRED'));
      }
      const result = await query(
        `WITH ${LOCK_TRANSACTION_CUSTOMER}, changed AS (
         UPDATE transactions t SET status = $3
           FROM customers c
          WHERE t.id = $1 AND c.id = t.customer_id AND t.customer_id IN (SELECT id FROM locked_customer) AND t.status = 'PENDING'
            AND t.deleted_at IS NULL
            AND (
                  (t.created_by_user_id = t.owner_user_id AND c.linked_user_id = $2 AND c.deleted_at IS NULL)
               OR (t.created_by_user_id = c.linked_user_id AND t.owner_user_id = $2)
            )
          RETURNING t.id
        ), logged AS (
          INSERT INTO transaction_events (transaction_id, actor_user_id, action, note)
          SELECT id, $2, $4, $5 FROM changed
          RETURNING transaction_id
        ) SELECT transaction_id AS id FROM logged`,
        [req.params.id, req.user!.sub, newStatus, action, note ?? null],
      );
      if (!result.rows[0]) {
        return next(new ApiError(404, 'Lançamento pendente não encontrado para você', 'NOT_FOUND'));
      }
      res.json({ success: true, status: newStatus });
    } catch (err) {
      if (err instanceof z.ZodError)
        return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
      next(err);
    }
  };
}

// POST /api/transactions/:id/resend — só quem criou de fato; REJECTED volta para PENDING
router.post('/:id/resend', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const selected = await query(`SELECT id FROM transactions WHERE id = $1 AND created_by_user_id = $2 AND status = 'REJECTED' AND cardinality(selected_debt_ids) > 0 AND deleted_at IS NULL`, [req.params.id, req.user!.sub]);
    if (selected.rows.length) return next(new ApiError(409, 'Registre outro pagamento para selecionar novamente os lançamentos em aberto.', 'INSTALLMENT_PAYMENT_IMMUTABLE'));
    const result = await query(
      `WITH ${LOCK_TRANSACTION_CUSTOMER}, changed AS (
         UPDATE transactions SET status = 'PENDING'
          WHERE id = $1 AND created_by_user_id = $2 AND status = 'REJECTED' AND deleted_at IS NULL
            AND customer_id IN (SELECT id FROM locked_customer)
          RETURNING id
       ), logged AS (
         INSERT INTO transaction_events (transaction_id, actor_user_id, action)
         SELECT id, $2, 'RESENT' FROM changed
         RETURNING transaction_id
       ) SELECT transaction_id AS id FROM logged`,
      [req.params.id, req.user!.sub],
    );
    if (!result.rows[0]) {
      return next(new ApiError(404, 'Lançamento recusado não encontrado', 'NOT_FOUND'));
    }
    res.json({ success: true, status: 'PENDING' });
  } catch (err) {
    next(err);
  }
});

// POST /api/transactions/:id/cancel — o dono pode cancelar um lançamento pendente.
// Também permite encerrar pendências presas quando uma das contas foi encerrada.
router.post('/:id/cancel', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const found = await query(
      `SELECT t.id, t.status, t.created_by_user_id, t.owner_user_id, c.linked_user_id,
              (
                creator.deleted_at IS NOT NULL AND creator.purge_completed_at IS NULL
              ) AS creator_closed,
              (
                other_user.deleted_at IS NOT NULL AND other_user.purge_completed_at IS NULL
              ) AS other_closed
         FROM transactions t
         JOIN customers c ON c.id = t.customer_id
         JOIN users creator ON creator.id = t.created_by_user_id
         LEFT JOIN users other_user ON other_user.id = CASE
           WHEN t.created_by_user_id = t.owner_user_id THEN c.linked_user_id
           ELSE t.owner_user_id
         END
        WHERE t.id = $1
          AND t.status = 'PENDING'
          AND t.deleted_at IS NULL
          AND (
                t.created_by_user_id = $2
             OR t.owner_user_id = $2
             OR c.linked_user_id = $2
          )`,
      [req.params.id, req.user!.sub],
    );
    const row = found.rows[0];
    if (!row) {
      return next(new ApiError(404, 'Lançamento pendente não encontrado', 'NOT_FOUND'));
    }
    const callerIsCreator = row.created_by_user_id === req.user!.sub;
    const callerIsOwner = row.owner_user_id === req.user!.sub;
    const allowed =
      callerIsOwner || (callerIsCreator ? row.other_closed === true : row.creator_closed === true);
    if (!allowed) {
      return next(
        new ApiError(
          403,
          'Este lançamento pendente não pode ser cancelado por esta conta.',
          'CANCEL_NOT_ALLOWED',
        ),
      );
    }
    const updated = await query(
      `WITH ${LOCK_TRANSACTION_CUSTOMER}, changed AS (
         UPDATE transactions SET status = 'CANCELLED'
          WHERE id = $1 AND status = 'PENDING' AND deleted_at IS NULL
            AND customer_id IN (SELECT id FROM locked_customer)
          RETURNING id
       ), logged AS (
         INSERT INTO transaction_events (transaction_id, actor_user_id, action)
         SELECT id, $2, 'CANCELLED' FROM changed
         RETURNING transaction_id
       ) SELECT transaction_id AS id FROM logged`,
      [req.params.id, req.user!.sub],
    );
    if (!updated.rows[0]) {
      return next(new ApiError(404, 'Lançamento pendente não encontrado', 'NOT_FOUND'));
    }
    res.json({ success: true, status: 'CANCELLED' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/transactions/:id — dono oculta lançamento sem apagar a trilha.
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `WITH ${LOCK_TRANSACTION_CUSTOMER}, target AS MATERIALIZED (
         SELECT t.id, t.customer_id, t.type, t.installment_group_id
           FROM transactions t JOIN locked_customer c ON c.id = t.customer_id
          WHERE t.id = $1 AND t.owner_user_id = $2 AND t.deleted_at IS NULL
          FOR UPDATE OF t
       ), linked AS MATERIALIZED (
         SELECT target.id, target.type,
                EXISTS (
                  SELECT 1 FROM transactions p
                   WHERE p.customer_id = target.customer_id AND p.type = 'PAYMENT'
                     AND p.status IN ('CONFIRMED', 'PENDING') AND p.deleted_at IS NULL
                     AND (
                       p.applies_to_transaction_id = target.id OR
                       target.id = ANY(p.selected_debt_ids) OR
                       EXISTS (SELECT 1 FROM payment_allocations a WHERE a.payment_id = p.id AND a.debt_id = target.id) OR
                       (target.installment_group_id IS NOT NULL AND p.installment_group_id = target.installment_group_id)
                     )
                ) AS has_linked_payment
           FROM target
       ), changed AS (
         UPDATE transactions SET status = 'CANCELLED', deleted_at = NOW()
          WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL
            AND customer_id IN (SELECT id FROM locked_customer)
            AND NOT EXISTS (SELECT 1 FROM linked WHERE type = 'DEBT' AND has_linked_payment)
          RETURNING id
       ), logged AS (
         INSERT INTO transaction_events (transaction_id, actor_user_id, action, note)
         SELECT id, $2, 'CANCELLED', 'Lançamento removido pelo dono' FROM changed
         RETURNING transaction_id
       )
       SELECT target.id AS target_id, linked.type, linked.has_linked_payment,
              logged.transaction_id AS id
         FROM target JOIN linked ON linked.id = target.id
         LEFT JOIN logged ON logged.transaction_id = target.id`,
      [req.params.id, req.user!.sub],
    );
    const row = result.rows[0];
    if (!row) return next(new ApiError(404, 'Lançamento não encontrado', 'NOT_FOUND'));
    if (row.type === 'DEBT' && row.has_linked_payment) {
      return next(new ApiError(409, 'Não é possível excluir este fiado enquanto houver pagamentos vinculados. Remova ou desvincule os pagamentos primeiro.', 'DEBT_HAS_LINKED_PAYMENTS'));
    }
    if (!row.id) return next(new ApiError(404, 'Lançamento não encontrado', 'NOT_FOUND'));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/transactions/:id/events — trilha de auditoria (dono ou vinculado)
router.get('/:id/events', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const visible = await query(
      `SELECT t.id
         FROM transactions t
         JOIN customers c ON c.id = t.customer_id
        WHERE t.id = $1
          AND (t.owner_user_id = $2 OR (c.linked_user_id = $2 AND c.deleted_at IS NULL))`,
      [req.params.id, req.user!.sub],
    );
    if (!visible.rows[0]) return next(new ApiError(404, 'Lançamento não encontrado', 'NOT_FOUND'));

    const result = await query(
      `SELECT e.id, e.action, e.actor_user_id, e.note, e.created_at,
              split_part(trim(u.full_name), ' ', 1) AS actor_name
         FROM transaction_events e
         JOIN transactions t ON t.id = e.transaction_id
         JOIN customers c ON c.id = t.customer_id
         JOIN users u ON u.id = e.actor_user_id
        WHERE e.transaction_id = $1
          AND (t.owner_user_id = $2 OR (c.linked_user_id = $2 AND c.deleted_at IS NULL))
        ORDER BY e.created_at ASC, e.id ASC`,
      [req.params.id, req.user!.sub],
    );
    res.json({
      success: true,
      events: result.rows.map((event) => ({
        id: event.id,
        type: event.action,
        actor: { id: event.actor_user_id, displayName: event.actor_name },
        occurredAt: event.created_at,
        note: event.note,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;

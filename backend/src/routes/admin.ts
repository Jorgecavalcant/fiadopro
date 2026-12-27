import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { sendPasswordResetEmail } from '../services/email.js';
import { isLastActiveAdmin, LAST_ADMIN_BLOCK_MESSAGE } from '../services/lastAdmin.js';
import {
  BLOCK_REASONS,
  insertAuditEntry,
  listAdminAudit,
  updateAdminUser,
  validateRequiredNote,
  withTransaction,
} from '../services/adminAudit.js';
import {
  applyAdminReactivation,
  closedAccountStatus,
  maskPersonName,
} from '../services/accountAccess.js';
import {
  loadAdminOverview,
  overviewExportState,
  parseOverviewExportQuery,
  parseOverviewQuery,
  renderOverviewPdf,
  renderOverviewXlsx,
} from '../services/adminOverview.js';
import { createPromotion, grantPlan, listPlanGrants } from '../services/planGrants.js';
import { readUserPlansBatch } from '../services/plans.js';

const router = Router();

// Todas as rotas de admin exigem sessão válida + role='admin'
router.use(requireAuth, requireAdmin);

router.get('/subscriptions', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `SELECT u.full_name, s.plan, s.status, s.current_period_start, s.current_period_end,
              s.provider, s.stripe_subscription_id, s.grant_source
         FROM subscriptions s
         JOIN users u ON u.id = s.user_id
        WHERE u.deleted_at IS NULL
        ORDER BY s.updated_at DESC
        LIMIT 1000`,
    );
    const statusLabels: Record<string, string> = {
      active: 'Ativa',
      trialing: 'Em período de teste',
      canceled: 'Cancelada',
      past_due: 'Pagamento atrasado',
      unpaid: 'Falha de pagamento',
      incomplete: 'Pagamento pendente',
    };
    const planLabels: Record<string, string> = {
      FREE: 'Grátis',
      PRO: 'Pro',
      ENTERPRISE: 'Enterprise',
    };
    res.json({
      success: true,
      subscriptions: result.rows.map((row) => ({
        account: displayName(row.full_name),
        plan: planLabels[String(row.plan)] ?? 'Grátis',
        status: statusLabels[String(row.status)] ?? 'Sem assinatura ativa',
        periodStart: row.current_period_start,
        periodEnd: row.current_period_end,
        origin: row.grant_source
          ? 'Concessão manual'
          : row.provider === 'stripe' || row.stripe_subscription_id
            ? 'Stripe'
            : 'Outro',
      })),
    });
  } catch (err) {
    next(err);
  }
});

const SAFE_USER_FIELDS = `id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at,
  block_reason, block_note, legal_hold, blocked_at`;

function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  if (at <= 0) return '***';
  return `${email[0]}***${email.slice(at)}`;
}

function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `${phone.slice(0, Math.max(0, phone.length - 4)).replace(/\d/g, '*')}${digits.slice(-4)}`;
}

function displayName(name: string | null): string | null {
  if (!name) return null;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? null;
  return `${parts[0]} ${parts
    .slice(1)
    .map((part) => `${part[0]?.toUpperCase() ?? ''}.`)
    .join(' ')}`;
}

// ===================== USERS =====================

const ListUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
});

router.get('/users', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, search } = ListUsersQuerySchema.parse(req.query);
    const offset = (page - 1) * limit;

    const params: unknown[] = [];
    let whereClause = 'WHERE (deleted_at IS NULL OR legal_hold IS TRUE)';
    if (search) {
      params.push(`%${search}%`);
      whereClause += ` AND (full_name ILIKE $${params.length} OR email ILIKE $${params.length})`;
    }

    const countResult = await query(
      `SELECT COUNT(*)::int AS total FROM users ${whereClause}`,
      params,
    );
    const total = countResult.rows[0]?.total ?? 0;

    const listParams = [...params, limit, offset];
    const usersResult = await query(
      `SELECT ${SAFE_USER_FIELDS} FROM users ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams,
    );

    const plans = await readUserPlansBatch(usersResult.rows.map((user) => user.id));
    const planLabels: Record<string, string> = {
      FREE: 'Grátis',
      PRO: 'Pro',
      ENTERPRISE: 'Pro',
      ADMIN: 'Admin',
    };
    const users = usersResult.rows.map((user) => {
      const planCode = plans.get(user.id) ?? 'FREE';
      return {
        ...user,
        email: maskEmail(user.email),
        phone: maskPhone(user.phone),
        full_name: displayName(user.full_name),
        plan: planLabels[planCode] ?? 'Grátis',
      };
    });

    res.json({
      success: true,
      users,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

// GET /api/admin/users/:id — contato completo de um único registro para a ação administrativa.
router.get('/users/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `SELECT ${SAFE_USER_FIELDS} FROM users WHERE id = $1 AND (deleted_at IS NULL OR legal_hold IS TRUE)`,
      [req.params.id],
    );
    const user = result.rows[0];
    if (!user) return next(new ApiError(404, 'Usuário não encontrado', 'USER_NOT_FOUND'));
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

const ClosedListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

function closedListItem(row: Record<string, unknown>) {
  const legalHold = row.legal_hold === true;
  return {
    id: row.id,
    name: maskPersonName(row.full_name as string | null),
    deleted_at: row.deleted_at,
    days_left: Number(row.days_left ?? 0),
    status: closedAccountStatus(legalHold),
  };
}

const CLOSED_WHERE = `deleted_at IS NOT NULL AND purge_completed_at IS NULL`;

router.get('/users/closed', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = ClosedListQuerySchema.parse(req.query);
    const offset = (page - 1) * limit;
    const countResult = await query(
      `SELECT COUNT(*)::int AS total FROM users WHERE ${CLOSED_WHERE}`,
    );
    const total = countResult.rows[0]?.total ?? 0;
    const rows = await query(
      `SELECT id, full_name, deleted_at, legal_hold,
              GREATEST(0, CEIL(EXTRACT(EPOCH FROM (purge_after - NOW())) / 86400.0))::int AS days_left
         FROM users
        WHERE ${CLOSED_WHERE}
        ORDER BY purge_after ASC NULLS LAST
        LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    res.json({
      success: true,
      users: rows.rows.map((row) => closedListItem(row)),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

router.get('/users/closed/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const rows = await query(
      `SELECT id, full_name, deleted_at, purge_after, deleted_reason, legal_hold,
              GREATEST(0, CEIL(EXTRACT(EPOCH FROM (purge_after - NOW())) / 86400.0))::int AS days_left
         FROM users
        WHERE id = $1 AND ${CLOSED_WHERE}`,
      [req.params.id],
    );
    const row = rows.rows[0];
    if (!row) return next(new ApiError(404, 'Conta encerrada não encontrada', 'NOT_FOUND'));
    res.json({
      success: true,
      user: {
        ...closedListItem(row),
        purge_after: row.purge_after,
        deleted_reason: row.deleted_reason,
      },
    });
  } catch (err) {
    next(err);
  }
});

const ReactivateSchema = z.object({
  note: z.string().max(500),
});

router.post(
  '/users/:id/reactivate',
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = ReactivateSchema.parse(req.body ?? {});
      const noteError = validateRequiredNote(body.note);
      if (noteError) return next(new ApiError(400, noteError, 'VALIDATION_ERROR'));
      const note = body.note.trim();
      const outcome = await withTransaction(async (sql) => {
        const result = await applyAdminReactivation(sql, req.params.id);
        if ('missing' in result) {
          throw new ApiError(404, 'Usuário não encontrado', 'USER_NOT_FOUND');
        }
        const reactivated = 'user' in result ? result.user : undefined;
        if (!reactivated) {
          throw new ApiError(409, 'Esta conta não pode voltar.', 'NOT_REACTIVATABLE');
        }
        await insertAuditEntry(sql, {
          adminId: req.user!.sub,
          action: 'user.reactivate',
          targetUserId: req.params.id,
          reason: null,
          note,
          beforeState: { closed: true, legal_hold: result.beforeHold === true },
          afterState: {
            closed: false,
            legal_hold: reactivated.legal_hold,
            is_active: reactivated.is_active,
          },
          keepWhileOrderStands: reactivated.legal_hold,
        });
        return reactivated;
      });
      const message = outcome.legal_hold
        ? 'A conta saiu da fila de exclusão e continua bloqueada por ordem judicial.'
        : 'Conta reativada.';
      res.json({ success: true, user: outcome, message });
    } catch (err) {
      if (err instanceof z.ZodError)
        return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
      next(err);
    }
  },
);

const UpdateUserSchema = z
  .object({
    full_name: z.string().min(2).max(100).optional(),
    phone: z.string().max(20).nullable().optional(),
    is_active: z.boolean().optional(),
    block_reason: z.enum(BLOCK_REASONS).optional(),
    block_note: z.string().max(500).optional(),
    unblock_note: z.string().max(500).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.full_name !== undefined || data.phone !== undefined || data.is_active !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar (full_name, phone ou is_active)',
    },
  );

// PATCH /api/admin/users/:id — is_active, full_name, phone. Proibido mudar role por aqui.
router.patch('/users/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (Object.prototype.hasOwnProperty.call(req.body ?? {}, 'role')) {
      return next(
        new ApiError(400, 'Não é permitido alterar role por esta rota', 'ROLE_CHANGE_FORBIDDEN'),
      );
    }
    const body = UpdateUserSchema.parse(req.body);

    if (body.is_active === false && (await isLastActiveAdmin(req.params.id))) {
      return next(new ApiError(409, LAST_ADMIN_BLOCK_MESSAGE, 'LAST_ADMIN'));
    }

    const result = await updateAdminUser(req.user!.sub, req.params.id, body);
    if (result.error) return next(result.error);
    res.json({ success: true, user: result.user });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

// POST /api/admin/users/:id/reset-password — gera token e envia e-mail (padrão do forgot-password)
router.post(
  '/users/:id/reset-password',
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const result = await query(
        'SELECT id, email FROM users WHERE id = $1 AND deleted_at IS NULL AND is_active = true',
        [req.params.id],
      );
      const user = result.rows[0];
      if (!user)
        return next(new ApiError(404, 'Usuário não encontrado ou inativo', 'USER_NOT_FOUND'));

      const { v4: uuidv4 } = await import('uuid');
      const token = uuidv4().replace(/-/g, '');
      await withTransaction(async (sql) => {
        await sql(
          'UPDATE password_reset_tokens SET used = true WHERE user_id = $1 AND used = false',
          [user.id],
        );
        await sql('INSERT INTO password_reset_tokens (user_id, token) VALUES ($1, $2)', [
          user.id,
          token,
        ]);
        await insertAuditEntry(sql, {
          adminId: req.user!.sub,
          action: 'user.reset_password',
          targetUserId: user.id,
          reason: null,
          note: null,
          beforeState: { reset: false },
          afterState: { reset: true },
          keepWhileOrderStands: false,
        });
      });
      await sendPasswordResetEmail(user.email, token);

      res.json({ success: true, message: 'E-mail de redefinição de senha enviado.' });
    } catch (err) {
      next(err);
    }
  },
);

const AUDIT_ACTIONS = [
  'user.block',
  'user.unblock',
  'user.update',
  'user.reset_password',
  'user.reactivate',
  'settings.update',
  'overview.export',
  'grant.cortesia',
  'grant.trial',
  'grant.cupom',
  'promotion.create',
] as const;

const AuditQuerySchema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

router.get('/audit', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const filters = AuditQuerySchema.parse({
      action: req.query.action || undefined,
      from: req.query.from || undefined,
      to: req.query.to || undefined,
      page: req.query.page,
      limit: req.query.limit,
    });
    const data = await listAdminAudit(filters);
    res.json({ success: true, ...data });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, 'Filtro inválido.', 'VALIDATION_ERROR'));
    next(err);
  }
});

// ===================== METRICS =====================

// GET /api/admin/metrics — contagens + volume por mês (últimos 12 meses)
router.get('/metrics', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const [activeUsers, customersCount, transactionsCount, monthlyVolume] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total FROM users WHERE is_active = true AND deleted_at IS NULL`,
      ),
      query(`SELECT COUNT(*)::int AS total FROM customers WHERE deleted_at IS NULL`),
      query(`SELECT COUNT(*)::int AS total FROM transactions`),
      query(`
        SELECT
          to_char(date_trunc('month', occurred_at), 'YYYY-MM') AS month,
          COALESCE(SUM(amount), 0)::numeric AS volume,
          COUNT(*)::int AS count
        FROM transactions
        WHERE occurred_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
          AND status = 'CONFIRMED'
          AND deleted_at IS NULL
        GROUP BY 1
        ORDER BY 1
      `),
    ]);

    res.json({
      success: true,
      metrics: {
        activeUsers: activeUsers.rows[0]?.total ?? 0,
        customers: customersCount.rows[0]?.total ?? 0,
        transactions: transactionsCount.rows[0]?.total ?? 0,
        monthlyVolume: monthlyVolume.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ===================== VISÃO GERAL =====================

router.get('/overview', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const filters = parseOverviewQuery(req.query);
    const report = await loadAdminOverview(filters);
    res.json({ success: true, ...report });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    console.error('[admin.overview] Falha inesperada ao carregar visão geral', err);
    next(new ApiError(500, 'Não foi possível carregar a visão geral. Tente novamente.', 'OVERVIEW_LOAD_FAILED'));
  }
});

async function sendOverviewExport(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { format, ...filters } = parseOverviewExportQuery(req.query);
    const report = await loadAdminOverview(filters);
    const state = overviewExportState(report, format);
    await withTransaction(async (sql) => {
      await insertAuditEntry(sql, {
        adminId: req.user!.sub,
        action: 'overview.export',
        targetUserId: null,
        reason: null,
        note: null,
        beforeState: state,
        afterState: state,
        keepWhileOrderStands: false,
      });
    });
    const file =
      format === 'pdf' ? await renderOverviewPdf(report) : await renderOverviewXlsx(report);
    const filename = format === 'pdf' ? 'visao-geral.pdf' : 'visao-geral.xlsx';
    const contentType =
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(file);
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    console.error('[admin.overview.export] Falha inesperada ao exportar visão geral', err);
    next(new ApiError(500, 'Não foi possível exportar a visão geral. Tente novamente.', 'OVERVIEW_EXPORT_FAILED'));
  }
}

router.get('/overview/export', sendOverviewExport);
router.post('/overview/export', sendOverviewExport);

const GrantBody = z.object({
  userId: z.string().uuid('Informe o identificador da pessoa.'),
  kind: z.enum(['cortesia', 'trial', 'cupom'], {
    errorMap: () => ({ message: 'Informe cortesia, teste ou cupom.' }),
  }),
  plan: z.enum(['PRO', 'ENTERPRISE']).optional(),
  expiresAt: z.union([z.string().max(80), z.null()]).optional(),
  note: z
    .string({
      required_error:
        'Escreva uma observação com pelo menos 8 caracteres. Não cole CPF, senha ou Pix.',
    })
    .max(500, 'A observação pode ter no máximo 500 caracteres.'),
});

const PromotionBody = z.object({
  plan: z.enum(['PRO', 'ENTERPRISE'], {
    errorMap: () => ({ message: 'Informe o plano Pro ou Enterprise.' }),
  }),
  expiresAt: z.string({
    required_error: 'Informe um prazo futuro.',
  }),
  audience: z.enum(['all', 'selected'], {
    errorMap: () => ({
      message: 'Informe se a promoção vale para a base inteira ou para uma lista.',
    }),
  }),
  userIds: z.array(z.string().uuid('Informe o identificador da pessoa.')).optional(),
  note: z
    .string({
      required_error:
        'Escreva uma observação com pelo menos 8 caracteres. Não cole CPF, senha ou Pix.',
    })
    .max(500, 'A observação pode ter no máximo 500 caracteres.'),
  source: z.enum(['promocao', 'cupom']).optional(),
});

router.get('/grants', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await listPlanGrants();
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
});

router.post('/grants', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = GrantBody.parse(req.body ?? {});
    const grant = await grantPlan(req.user!.sub, body);
    res.json({ success: true, grant });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

router.post('/promotions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = PromotionBody.parse(req.body ?? {});
    const promotion = await createPromotion(req.user!.sub, body);
    res.json({ success: true, promotion });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

const ListTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  ownerId: z.string().uuid().optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidCalendarDate)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidCalendarDate)
    .optional(),
});

function isValidCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

router.get('/transaction-owners', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const result = await query(
      `SELECT DISTINCT u.id, u.full_name
         FROM users u JOIN transactions t ON t.owner_user_id = u.id
        WHERE u.deleted_at IS NULL AND ($1 = '' OR u.full_name ILIKE $2)
        ORDER BY u.full_name ASC LIMIT 100`,
      [search, `%${search}%`],
    );
    res.json({
      success: true,
      owners: result.rows.map((row) => ({ id: row.id, name: displayName(row.full_name) })),
    });
  } catch (err) {
    next(err);
  }
});

export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function transactionsWhere(filters: { ownerId?: string; from?: string; to?: string }) {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (filters.ownerId) {
    params.push(filters.ownerId);
    clauses.push(`t.owner_user_id = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    clauses.push(
      `t.created_at >= ($${params.length}::date::timestamp AT TIME ZONE 'America/Sao_Paulo')`,
    );
  }
  if (filters.to) {
    params.push(filters.to);
    clauses.push(
      `t.created_at < (($${params.length}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')`,
    );
  }
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

const TRANSACTION_SELECT = `SELECT t.id, t.type, t.status, t.amount, t.created_at, t.owner_user_id,
  owner.full_name AS owner_name, customer.name AS customer_name
 FROM transactions t
 JOIN users owner ON owner.id = t.owner_user_id
 JOIN customers customer ON customer.id = t.customer_id`;

router.get('/transactions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, ownerId, from, to } = ListTransactionsQuerySchema.parse(req.query);
    const offset = (page - 1) * limit;
    if ((from && !to) || (!from && to) || (from && to && from > to))
      return next(
        new ApiError(
          400,
          'Informe um período válido com data inicial e final.',
          'VALIDATION_ERROR',
        ),
      );
    const { where, params } = transactionsWhere({ ownerId, from, to });

    const countResult = await query(
      `SELECT COUNT(*)::int AS total FROM transactions t ${where}`,
      params,
    );
    const total = countResult.rows[0]?.total ?? 0;

    const transactionsResult = await query(
      `${TRANSACTION_SELECT} ${where} ORDER BY t.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );
    const plans = await readUserPlansBatch([
      ...new Set(transactionsResult.rows.map((transaction) => transaction.owner_user_id)),
    ]);

    const transactions = transactionsResult.rows.map((transaction) => {
      const { owner_user_id, ...transactionData } = transaction;
      return {
        ...transactionData,
        plan: plans.get(owner_user_id) ?? 'FREE',
        owner_name: displayName(transaction.owner_name),
        customer_name: displayName(transaction.customer_name),
        linked_user_name: displayName(transaction.linked_user_name),
        dono: displayName(transaction.owner_name),
        cliente: displayName(transaction.customer_name),
        tipo: transaction.type,
        valor: transaction.amount,
        data: transaction.created_at,
      };
    });

    res.json({
      success: true,
      transactions,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

router.get(
  '/transactions/export.csv',
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const filters = ListTransactionsQuerySchema.omit({ page: true, limit: true }).parse(
        req.query,
      );
      if (
        (filters.from && !filters.to) ||
        (!filters.from && filters.to) ||
        (filters.from && filters.to && filters.from > filters.to)
      )
        return next(
          new ApiError(
            400,
            'Informe um período válido com data inicial e final.',
            'VALIDATION_ERROR',
          ),
        );
      const { where, params } = transactionsWhere(filters);
      const result = await query(
        `${TRANSACTION_SELECT} ${where} ORDER BY t.created_at DESC LIMIT 10000`,
        params,
      );
      const plans = await readUserPlansBatch([
        ...new Set(result.rows.map((row) => row.owner_user_id)),
      ]);
      const header = ['Dono', 'Cliente', 'Plano', 'Tipo', 'Status', 'Valor', 'Data'];
      const lines = result.rows.map((row) =>
        [
          displayName(row.owner_name),
          displayName(row.customer_name),
          plans.get(row.owner_user_id) ?? 'FREE',
          row.type,
          row.status,
          row.amount,
          row.created_at,
        ]
          .map(csvCell)
          .join(','),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="lancamentos.csv"');
      res.send(`\uFEFF${[header.map(csvCell).join(','), ...lines].join('\r\n')}`);
    } catch (err) {
      if (err instanceof z.ZodError)
        return next(new ApiError(400, 'Filtro inválido.', 'VALIDATION_ERROR'));
      next(err);
    }
  },
);

export default router;

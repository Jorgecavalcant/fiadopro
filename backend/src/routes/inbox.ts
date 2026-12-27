import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { confirmedBalanceExpr } from '../domain/balance.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);
const NotificationReadSchema = z.object({ key: z.string().min(1).max(255) });

router.get('/notifications/reads', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query('SELECT notification_key, read_at FROM notification_reads WHERE user_id = $1', [req.user!.sub]);
    res.json({ success: true, reads: result.rows });
  } catch (err) { next(err); }
});

router.post('/notifications/reads', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = NotificationReadSchema.safeParse(req.body);
    if (!parsed.success) return next(new ApiError(400, 'Notificação inválida', 'INVALID_NOTIFICATION'));
    const key = parsed.data.key;
    const allowed = await query(
      `SELECT 1 FROM transactions t JOIN customers c ON c.id = t.customer_id
         LEFT JOIN users lu ON lu.id = c.linked_user_id AND lu.deleted_at IS NULL AND lu.purge_completed_at IS NULL
        WHERE t.id::text = $1 AND t.status = 'PENDING' AND t.deleted_at IS NULL AND (
          (c.linked_user_id = $2 AND c.deleted_at IS NULL AND t.created_by_user_id = c.owner_user_id)
          OR (c.owner_user_id = $2 AND c.deleted_at IS NULL AND lu.id IS NOT NULL AND t.created_by_user_id = c.linked_user_id)
          OR (c.owner_user_id = $2 AND c.deleted_at IS NULL AND t.created_by_user_id = $2 AND c.linked_user_id IS NOT NULL)
        ) LIMIT 1`, [key, req.user!.sub],
    );
    if (!allowed.rows[0]) return next(new ApiError(404, 'Notificação não encontrada', 'NOTIFICATION_NOT_FOUND'));
    const result = await query(
      `INSERT INTO notification_reads (user_id, notification_key) VALUES ($1, $2)
       ON CONFLICT (user_id, notification_key) DO UPDATE SET read_at = EXCLUDED.read_at
       RETURNING notification_key, read_at`, [req.user!.sub, key],
    );
    res.json({ success: true, read: result.rows[0] });
  } catch (err) { next(err); }
});

/**
 * GET /api/inbox — lançamentos PENDING que EU preciso aprovar/recusar.
 * Bidirecional: (a) sou o usuário vinculado do cliente e o DONO lançou
 * contra mim (ex.: Jorge lança uma despesa para o Dyllan aprovar); ou
 * (b) sou o dono do cadastro e o cliente vinculado (a contraparte)
 * registrou um pagamento que eu preciso conferir/aprovar.
 * "counterpart_*" é sempre a OUTRA pessoa nessa relação especifica.
 */
router.get('/inbox', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `SELECT t.id, t.type, t.amount, t.description, t.occurred_at, t.due_date, t.status,
              t.attachment, t.created_at,
              (nr.notification_key IS NOT NULL) AS is_read,
              c.name AS customer_name,
              CASE WHEN c.linked_user_id = $1 THEN o.id ELSE lu.id END AS counterpart_id,
              CASE WHEN c.linked_user_id = $1 THEN o.full_name ELSE lu.full_name END AS counterpart_name,
              CASE WHEN c.linked_user_id = $1 THEN o.phone ELSE lu.phone END AS counterpart_phone
         FROM transactions t
         JOIN customers c ON c.id = t.customer_id
         JOIN users o ON o.id = t.owner_user_id
         LEFT JOIN users lu ON lu.id = c.linked_user_id
         LEFT JOIN notification_reads nr ON nr.user_id = $1 AND nr.notification_key = t.id::text
        WHERE t.status = 'PENDING' AND t.deleted_at IS NULL
          AND (
                (c.linked_user_id = $1 AND t.created_by_user_id = c.owner_user_id)
             OR (c.owner_user_id = $1 AND t.created_by_user_id = c.linked_user_id)
          )
        ORDER BY t.created_at DESC`,
      [req.user!.sub],
    );
    res.json({ success: true, items: result.rows, total: result.rowCount });
  } catch (err) {
    next(err);
  }
});

/** Pendências que eu criei; não concede permissão para decidir sobre elas. */
router.get('/inbox/sent', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `SELECT t.id, t.type, t.amount, t.description, t.occurred_at, t.due_date, t.status,
              (SELECT e.note FROM transaction_events e WHERE e.transaction_id = t.id AND e.action = 'REJECTED' ORDER BY e.created_at DESC LIMIT 1) AS rejection_reason,
              t.attachment, t.created_at, c.name AS customer_name,
              (nr.notification_key IS NOT NULL) AS is_read,
              COALESCE(lu.full_name, c.name) AS counterpart_name,
              (c.linked_user_id IS NOT NULL) AS linked
         FROM transactions t
         JOIN customers c ON c.id = t.customer_id
         LEFT JOIN users lu ON lu.id = c.linked_user_id
         LEFT JOIN notification_reads nr ON nr.user_id = $1 AND nr.notification_key = t.id::text
        WHERE (t.status IN ('PENDING', 'REJECTED') OR (t.status = 'CONFIRMED' AND c.linked_user_id IS NULL))
          AND t.deleted_at IS NULL
          AND t.created_by_user_id = $1
          AND t.owner_user_id = $1
          AND c.owner_user_id = $1
          AND c.deleted_at IS NULL
        ORDER BY t.created_at DESC
        LIMIT 100`,
      [req.user!.sub],
    );
    res.json({ success: true, items: result.rows, total: result.rowCount });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/counterpart — minha visão como CLIENTE: saldo a pagar/receber
 * por comerciante, calculado com lançamentos CONFIRMED e PENDING.
 */
router.get('/counterpart', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `SELECT o.id AS owner_id,
              o.full_name AS owner_name,
              o.phone AS owner_phone,
              o.pix_key AS owner_pix_key,
              c.id AS customer_id,
              ${confirmedBalanceExpr('t.')} AS balance,
              COUNT(*) FILTER (WHERE t.status = 'PENDING' AND t.deleted_at IS NULL)  AS pending_count,
              COUNT(*) FILTER (WHERE t.status IN ('CONFIRMED', 'PENDING') AND t.deleted_at IS NULL) AS confirmed_count,
              MAX(t.occurred_at) FILTER (WHERE t.deleted_at IS NULL) AS last_activity,
              BOOL_OR(o.deleted_at IS NOT NULL AND o.purge_completed_at IS NULL) AS owner_closed
         FROM customers c
         JOIN users o ON o.id = c.owner_user_id
         LEFT JOIN transactions t ON t.customer_id = c.id
        WHERE c.linked_user_id = $1 AND c.deleted_at IS NULL
        GROUP BY o.id, o.full_name, o.phone, o.pix_key, c.id
        ORDER BY o.full_name ASC`,
      [req.user!.sub],
    );
    res.json({ success: true, counterparts: result.rows, total: result.rowCount });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/counterpart/:customerId/transactions — histórico completo (todos
 * os status) do MEU relacionamento como cliente com um comerciante
 * específico. Só o usuário vinculado a esse customer pode ver.
 */
router.get(
  '/counterpart/:customerId/transactions',
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const owns = await query(
        `SELECT id FROM customers WHERE id = $1 AND linked_user_id = $2 AND deleted_at IS NULL`,
        [req.params.customerId, req.user!.sub],
      );
      if (!owns.rows[0])
        return next(new ApiError(404, 'Relacionamento não encontrado', 'NOT_FOUND'));

      const result = await query(
        `SELECT id, type, status, amount, description, occurred_at, due_date,
              payment_method, attachment, created_by_user_id, applies_to_transaction_id,
              created_at, updated_at
         FROM transactions
        WHERE customer_id = $1 AND deleted_at IS NULL
        ORDER BY occurred_at DESC
        LIMIT 2000`,
        [req.params.customerId],
      );
      res.json({ success: true, transactions: result.rows, total: result.rowCount });
    } catch (err) {
      next(err);
    }
  },
);

export default router;

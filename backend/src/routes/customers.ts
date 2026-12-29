import { Router, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getClient, query } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { linkCustomer } from '../services/linking.js';
import { normalizeEmail } from '../utils/normalizeEmail.js';
import { assertValidBrPhoneOrEmpty, normalizePhone } from '../utils/phone.js';
import { OWN_EMAIL_MESSAGE, OWN_PHONE_MESSAGE } from '../services/accountAccess.js';
import { assertCanAddCustomers, maxFor } from '../services/planLimits.js';
import { getUserPlan } from '../services/plans.js';
import { EventSchema } from './events.js';
import { RegistrationDataSchema } from '../domain/registrationData.js';
import { confirmedBalanceExpr } from '../domain/balance.js';

const router = Router();
router.use(requireAuth);

const NoteSchema = z.object({
  id: z.string().min(1),
  text: z.string().max(2000),
  createdAt: z.number(),
});

export const CustomerSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Informe o nome').max(255),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().max(255).optional().nullable(),
  pix_key: z.string().max(140).optional().nullable(),
  trusted: z.boolean().optional(),
  overpayment_strategy: z.enum(['PROFIT', 'RETURN']).optional(),
  notes: z.array(NoteSchema).max(200).optional(),
  score: z.number().int().min(0).max(1000).optional().nullable(),
  registration_data: RegistrationDataSchema.optional(),
});

const CUSTOMER_COLUMNS = `id, owner_user_id, linked_user_id, is_active, name, phone, email, pix_key,
  trusted, overpayment_strategy, notes, score, registration_data, created_at, updated_at`;
const requiresRegistrationData = (req: AuthRequest) => req.headers?.['x-registration-flow'] === 'v1';

const normalizeCustomerName = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

const SplitCommitSchema = z.object({
  eventId: z.string().uuid(),
  event: EventSchema,
  customers: z.array(z.object({ id: z.string().uuid(), name: z.string().min(1).max(255) }).strict()).max(500),
  creates: z.array(z.object({ id: z.string().uuid(), customerName: z.string().min(1).max(255), amount: z.number().finite().positive(), description: z.string().max(2000), dueDate: z.number().finite().nullable() }).strict()).max(500),
  updates: z.array(z.object({ id: z.string().uuid(), amount: z.number().finite().positive(), description: z.string().max(2000), dueDate: z.number().finite().nullable() }).strict()).max(500),
}).strict();

const counterpartClosedExpr = (userParam: '$1' | '$2', prefix = 'customers') => `CASE
  WHEN ${prefix}.owner_user_id = ${userParam} THEN EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = ${prefix}.linked_user_id
       AND u.deleted_at IS NOT NULL AND u.purge_completed_at IS NULL
  )
  ELSE EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = ${prefix}.owner_user_id
       AND u.deleted_at IS NOT NULL AND u.purge_completed_at IS NULL
  )
END AS counterpart_closed`;

/**
 * Outro cliente ativo da mesma loja com o mesmo celular.
 * Sem índice único: um número já repetido na base não pode derrubar o deploy.
 * A comparação usa normalizePhone (só dígitos, sem DDI 55 e sem zero à esquerda).
 */
export async function activeCustomerWithSamePhone(
  ownerId: string,
  phone: string | null | undefined,
  excludeId?: string | null,
  runQuery: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> = query,
): Promise<{ id: string; name: string } | null> {
  const normalized = normalizePhone(phone);
  if (normalized === '') return null;
  // fn_norm_phone espelha normalizePhone: remove DDI 55 quando há 12+ dígitos
  // e zeros à esquerda. A expressão usa o índice funcional de migrations 003/018.
  const result = await runQuery(
    `SELECT id, name, phone
       FROM customers
      WHERE owner_user_id = $1
        AND deleted_at IS NULL
        AND fn_norm_phone(phone) = $3
        AND fn_norm_phone(phone) <> ''
        AND ($2::uuid IS NULL OR id <> $2::uuid)`,
    [ownerId, excludeId ?? null, normalized],
  );
  const row = result.rows[0];
  return row ? { id: String(row.id), name: String(row.name ?? '') } : null;
}

/**
 * Outro cliente ativo da mesma loja com o mesmo e-mail, comparado após normalização.
 */
export async function activeCustomerWithSameEmail(
  ownerId: string,
  email: string | null | undefined,
  excludeId?: string | null,
  runQuery: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> = query,
): Promise<{ id: string; name: string } | null> {
  const normalized = normalizeEmail(email ?? '');
  if (normalized === '') return null;
  const result = await runQuery(
    `SELECT id, name, email
       FROM customers
      WHERE owner_user_id = $1
        AND deleted_at IS NULL
        AND lower(btrim(email)) = $3
        AND ($2::uuid IS NULL OR id <> $2::uuid)`,
    [ownerId, excludeId ?? null, normalized],
  );
  const row = result.rows[0];
  return row ? { id: String(row.id), name: String(row.name ?? '') } : null;
}

export function duplicatePhoneError(found: { id: string; name: string }): ApiError {
  return new ApiError(409, `Já existe ${found.name} com esse número`, 'DUPLICATE_PHONE', {
    existingCustomerId: found.id,
  });
}

export function duplicateEmailError(found: { id: string; name: string }): ApiError {
  return new ApiError(409, `Já existe ${found.name} com esse e-mail`, 'DUPLICATE_EMAIL', {
    existingCustomerId: found.id,
  });
}

async function ownContactError(
  userId: string,
  phone?: string | null,
  email?: string | null,
): Promise<string | null> {
  const touchesPhone = phone !== undefined && phone !== null && phone !== '';
  const touchesEmail = email !== undefined && email !== null && email !== '';
  if (!touchesPhone && !touchesEmail) return null;
  const me = await query('SELECT email, phone FROM users WHERE id = $1', [userId]);
  const row = me.rows[0];
  if (!row) return null;
  if (
    touchesPhone &&
    normalizePhone(phone) !== '' &&
    normalizePhone(phone) === normalizePhone(row.phone)
  ) {
    return OWN_PHONE_MESSAGE;
  }
  if (touchesEmail && normalizeEmail(email as string) === normalizeEmail(String(row.email ?? ''))) {
    return OWN_EMAIL_MESSAGE;
  }
  return null;
}

function isUniqueViolation(err: unknown): err is { code: string; constraint?: string; detail?: string } {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === '23505';
}

async function uniqueViolationError(
  err: unknown,
  ownerId: string,
  phone?: string | null,
  email?: string | null,
  excludeId?: string | null,
): Promise<ApiError | null> {
  if (!isUniqueViolation(err)) return null;

  const constraint = String(err.constraint ?? '').toLowerCase();
  const detail = String(err.detail ?? '').toLowerCase();
  const emailConstraint = constraint.includes('email') || detail.includes('email');
  const phoneConstraint = constraint.includes('phone') || detail.includes('phone');

  if (emailConstraint) {
    const found = await activeCustomerWithSameEmail(ownerId, email, excludeId);
    if (found) return duplicateEmailError(found);
  }
  if (phoneConstraint) {
    const found = await activeCustomerWithSamePhone(ownerId, phone, excludeId);
    if (found) return duplicatePhoneError(found);
  }

  if (!emailConstraint && email) {
    const found = await activeCustomerWithSameEmail(ownerId, email, excludeId);
    if (found) return duplicateEmailError(found);
  }
  if (!phoneConstraint && phone) {
    const found = await activeCustomerWithSamePhone(ownerId, phone, excludeId);
    if (found) return duplicatePhoneError(found);
  }
  return null;
}

// GET /api/customers — clientes do dono e relações compartilhadas com a contraparte.
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query(
      `SELECT c.id, c.owner_user_id, c.linked_user_id, c.is_active, c.name, c.phone, c.email, c.pix_key,
              c.overpayment_strategy, c.created_at, c.updated_at,
              (c.owner_user_id <> $1) AS is_counterpart,
              CASE WHEN c.owner_user_id = $1 THEN c.registration_data ELSE NULL END AS registration_data,
              CASE WHEN c.owner_user_id = $1 THEN c.notes ELSE '[]'::jsonb END AS notes,
              CASE WHEN c.owner_user_id = $1 THEN c.score ELSE NULL END AS score,
              CASE WHEN c.owner_user_id = $1 THEN c.trusted ELSE FALSE END AS trusted,
              ${confirmedBalanceExpr('t.')} AS balance,
              COUNT(*) FILTER (WHERE t.status = 'PENDING' AND t.deleted_at IS NULL) AS pending_count,
              ${counterpartClosedExpr('$1', 'c')}
         FROM customers c
         LEFT JOIN transactions t ON t.customer_id = c.id
        WHERE (c.owner_user_id = $1 OR c.linked_user_id = $1) AND c.deleted_at IS NULL
        GROUP BY c.id
        ORDER BY c.name ASC`,
      [req.user!.sub],
    );
    res.json({ success: true, customers: result.rows, total: result.rowCount });
  } catch (err) {
    next(err);
  }
});

// POST /api/customers — cria (aceita id do cliente para sync offline-first)
router.post('/split-participants', async (req: AuthRequest, res: Response, next: NextFunction) => {
  const plan = await getUserPlan(req.user!.sub);
  const client = await getClient();
  try {
    const { names, eventId } = z.object({ names: z.array(z.string().trim().min(1).max(255)).max(500), eventId: z.string().uuid() }).strict().parse(req.body);
    const ownerId = req.user!.sub;
    const max = maxFor(plan, 'participants');
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [ownerId]);
    const events = await client.query(
      `SELECT participants FROM bill_events WHERE id=$1 AND owner_user_id=$2 AND deleted_at IS NULL FOR UPDATE`,
      [eventId, ownerId],
    );
    if (!events.rows[0]) throw new ApiError(404, 'Evento não encontrado.', 'NOT_FOUND');
    const participants = events.rows[0].participants;
    if (!Array.isArray(participants)) throw new ApiError(400, 'Participantes inválidos.', 'VALIDATION_ERROR');
    const uniqueNames = [...new Map(names.map((name) => [normalizeCustomerName(name), name.trim().replace(/\s+/g, ' ')])).values()];
    const missingNames = uniqueNames.filter((name) => !participants.some((participant) => normalizeCustomerName(String(participant.name ?? '')) === normalizeCustomerName(name)));
    const eventDetails = await client.query(`SELECT owner_participating FROM bill_events WHERE id=$1 AND owner_user_id=$2`, [eventId, ownerId]);
    const participantCount = participants.length - (eventDetails.rows[0]?.owner_participating && participants.some((participant) => participant.isOwner) ? 1 : 0);
    if (max !== null && participantCount + missingNames.length > max) {
      throw new ApiError(403, `Seu plano permite até ${max} participantes por evento.`, 'PLAN_LIMIT');
    }
    const existing = await client.query(
      `SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE owner_user_id=$1 AND deleted_at IS NULL AND is_active=TRUE ORDER BY created_at`, [ownerId],
    );
    const inactive = await client.query(`SELECT name FROM customers WHERE owner_user_id=$1 AND deleted_at IS NULL AND is_active=FALSE`, [ownerId]);
    if (uniqueNames.some((name) => inactive.rows.some((row) => normalizeCustomerName(String(row.name)) === normalizeCustomerName(name)))) {
      throw new ApiError(409, 'Um participante está inativo. Reative o cliente antes de confirmar o rateio.', 'INACTIVE_SPLIT_CUSTOMER');
    }
    const customers = [...existing.rows];
    const resolved = uniqueNames.map((name) => {
      let customer = customers.find((row) => normalizeCustomerName(String(row.name ?? '')) === normalizeCustomerName(name));
      if (!customer) {
        customer = { id: crypto.randomUUID(), name, phone: '', owner_user_id: ownerId, linked_user_id: null };
        customers.push(customer);
      }
      return { name, customer };
    });
    await assertCanAddCustomers(ownerId, resolved.filter(({ customer }) => !existing.rows.some((row) => row.id === customer.id)).length, plan, (sql, params) => client.query(sql, params));
    await client.query('COMMIT');
    res.json({ success: true, customers: resolved.map(({ name, customer }) => ({ name, customer })) });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (err instanceof z.ZodError) return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  } finally { client.release(); }
});

// Confirma cliente, evento e lançamentos do rateio em uma única transação.
router.post('/confirm-split', async (req: AuthRequest, res: Response, next: NextFunction) => {
  const plan = await getUserPlan(req.user!.sub);
  const client = await getClient();
  try {
    const body = SplitCommitSchema.parse(req.body);
    if (body.event.id !== body.eventId) throw new ApiError(400, 'Identificador do evento inválido.', 'VALIDATION_ERROR');
    const ownerId = req.user!.sub;
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [ownerId]);
    const event = await client.query(`SELECT id FROM bill_events WHERE id=$1 AND owner_user_id=$2 AND deleted_at IS NULL FOR UPDATE`, [body.eventId, ownerId]);
    if (!event.rows[0]) throw new ApiError(404, 'Evento não encontrado.', 'NOT_FOUND');
    await client.query('SELECT id FROM customers WHERE owner_user_id=$1 AND deleted_at IS NULL ORDER BY id FOR UPDATE', [ownerId]);
    const inactive = await client.query(`SELECT name FROM customers WHERE owner_user_id=$1 AND deleted_at IS NULL AND is_active=FALSE ORDER BY id FOR UPDATE`, [ownerId]);
    if (body.customers.some((customer) => inactive.rows.some((row) => normalizeCustomerName(String(row.name)) === normalizeCustomerName(customer.name)))) {
      throw new ApiError(409, 'Um participante está inativo. Reative o cliente antes de confirmar o rateio.', 'INACTIVE_SPLIT_CUSTOMER');
    }
    const customers = await client.query(`SELECT id, name, linked_user_id FROM customers WHERE owner_user_id=$1 AND deleted_at IS NULL AND is_active=TRUE ORDER BY id FOR UPDATE`, [ownerId]);
    const resolved = new Map<string, { id: string; name: string; linkedUserId: string | null }>();
    for (const row of customers.rows) resolved.set(normalizeCustomerName(String(row.name)), { id: String(row.id), name: String(row.name), linkedUserId: row.linked_user_id ? String(row.linked_user_id) : null });
    const requestedNew = body.customers.filter((customer) => !resolved.has(normalizeCustomerName(customer.name)));
    await assertCanAddCustomers(ownerId, requestedNew.length, plan, (sql, params) => client.query(sql, params));
    for (const customer of requestedNew) {
      const inserted = await client.query(`INSERT INTO customers (id, owner_user_id, name, phone) VALUES ($1,$2,$3,'') RETURNING id,name`, [customer.id, ownerId, customer.name]);
      resolved.set(normalizeCustomerName(customer.name), { id: String(inserted.rows[0].id), name: String(inserted.rows[0].name), linkedUserId: null });
    }
    const participants = body.event.participants;
    const participantCount = participants.length - (body.event.ownerParticipating && participants.some((participant) => participant.isOwner) ? 1 : 0);
    const maxParticipants = maxFor(plan, 'participants');
    if (maxParticipants !== null && participantCount > maxParticipants) throw new ApiError(403, `Seu plano permite até ${maxParticipants} participantes por evento.`, 'PLAN_LIMIT');

    for (const update of body.updates) {
      const result = await client.query(`UPDATE transactions SET amount=$3, description=$4, due_date=$5, updated_at=NOW() WHERE id=$1 AND owner_user_id=$2 AND event_id=$6 AND deleted_at IS NULL RETURNING id`, [update.id, ownerId, update.amount, update.description, update.dueDate === null ? null : new Date(update.dueDate), body.eventId]);
      if (!result.rows[0]) throw new ApiError(409, 'Um lançamento deste rateio mudou. Atualize a tela e tente novamente.', 'SPLIT_CONFLICT');
    }
    for (const creation of body.creates) {
      const customer = resolved.get(normalizeCustomerName(creation.customerName));
      if (!customer) throw new ApiError(400, 'Não foi possível vincular um participante do rateio.', 'SPLIT_CUSTOMER_MISSING');
      await client.query(`INSERT INTO transactions (id, customer_id, owner_user_id, created_by_user_id, type, status, amount, description, occurred_at, due_date, event_id) VALUES ($1,$2,$3,$3,'DEBT',$4,$5,$6,NOW(),$7,$8)`, [creation.id, customer.id, ownerId, customer.linkedUserId ? 'PENDING' : 'CONFIRMED', creation.amount, creation.description, creation.dueDate === null ? null : new Date(creation.dueDate), body.eventId]);
      await client.query(`INSERT INTO transaction_events (transaction_id, actor_user_id, action) VALUES ($1,$2,'CREATED')`, [creation.id, ownerId]);
    }
    await client.query(`UPDATE bill_events SET name=$3,event_date=$4,items=$5::jsonb,participants=$6::jsonb,is_completed=TRUE,owner_participating=$7,split_dirty=FALSE,updated_at=NOW() WHERE id=$1 AND owner_user_id=$2`, [body.eventId, ownerId, body.event.name, new Date(body.event.date), JSON.stringify(body.event.items), JSON.stringify(body.event.participants), body.event.ownerParticipating]);
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (err instanceof z.ZodError) return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  } finally { client.release(); }
});

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  let body: z.infer<typeof CustomerSchema> | undefined;
  try {
    body = CustomerSchema.parse(req.body);
    if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== '') {
      const phoneValidation = assertValidBrPhoneOrEmpty(body.phone);
      if (!phoneValidation.ok || !/^[\d\s()+-]+$/.test(body.phone))
        return next(new ApiError(400, phoneValidation.ok ? 'Informe um telefone brasileiro válido com DDD.' : phoneValidation.message, 'VALIDATION_ERROR'));
    }
    const own = await ownContactError(req.user!.sub, body.phone, body.email);
    if (own) return next(new ApiError(400, own, 'OWN_CONTACT'));
    const duplicatePhone = await activeCustomerWithSamePhone(
      req.user!.sub,
      body.phone,
      body.id ?? null,
    );
    if (duplicatePhone) return next(duplicatePhoneError(duplicatePhone));
    const duplicateEmail = await activeCustomerWithSameEmail(
      req.user!.sub,
      body.email,
      body.id ?? null,
    );
    if (duplicateEmail) return next(duplicateEmailError(duplicateEmail));

    const userId = req.user!.sub;
    let adding = 1;
    if (body.id) {
      const existing = await query(
        `SELECT 1 FROM customers WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL`,
        [body.id, userId],
      );
      if (existing.rows.length > 0) adding = 0;
    }
    const plan = adding === 1 ? await getUserPlan(userId) : undefined;
    const client = await getClient();
    let result;
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      if (adding === 1) await assertCanAddCustomers(userId, 1, plan, (sql, params) => client.query(sql, params));
      result = await client.query(
      `INSERT INTO customers (id, owner_user_id, name, phone, email, pix_key, trusted, overpayment_strategy, notes, score, registration_data)
       VALUES (COALESCE($1::uuid, uuid_generate_v4()), $2, $3, $4, $5, $6, COALESCE($7, FALSE), COALESCE($8, 'RETURN'), COALESCE($9::jsonb, '[]'::jsonb), $10, $11::jsonb)
       ON CONFLICT (id) DO NOTHING
       RETURNING ${CUSTOMER_COLUMNS}`,
      [
        body.id ?? null,
        req.user!.sub,
        body.name,
        body.phone ?? '',
        body.email ? normalizeEmail(body.email) : body.email ?? null,
        body.pix_key ?? null,
        body.trusted ?? null,
        body.overpayment_strategy ?? null,
        body.notes ? JSON.stringify(body.notes) : null,
        body.score ?? null,
        body.registration_data ? JSON.stringify(body.registration_data) : null,
      ],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    if (!result.rows[0]) return next(new ApiError(409, 'Cliente já existe', 'ALREADY_EXISTS'));
    const customer = result.rows[0];
    customer.linked_user_id = await linkCustomer(customer.id);
    res.status(201).json({
      success: true,
      customer,
      link_notice: customer.linked_user_id
        ? 'conta encontrada e vinculada'
        : 'ainda não tem conta no Fiado Pro',
    });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    const uniqueError = await uniqueViolationError(
      err,
      req.user!.sub,
      body?.phone,
      body?.email,
      body?.id ?? null,
    );
    if (uniqueError) return next(uniqueError);
    next(err);
  }
});

// GET /api/customers/:id — owners and the linked counterpart may read the relationship.
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!z.string().uuid().safeParse(req.params.id).success)
      return next(new ApiError(400, 'Identificador de cliente inválido', 'VALIDATION_ERROR'));
    const result = await query(
      `SELECT id, owner_user_id, linked_user_id, is_active, name, phone, email, pix_key,
              overpayment_strategy, created_at, updated_at,
              (owner_user_id <> $2) AS is_counterpart,
              CASE WHEN owner_user_id = $2 THEN registration_data ELSE NULL END AS registration_data,
              CASE WHEN owner_user_id = $2 THEN notes ELSE '[]'::jsonb END AS notes,
              CASE WHEN owner_user_id = $2 THEN score ELSE NULL END AS score,
              CASE WHEN owner_user_id = $2 THEN trusted ELSE FALSE END AS trusted,
              ${counterpartClosedExpr('$2')}
         FROM customers
        WHERE id = $1 AND (owner_user_id = $2 OR linked_user_id = $2) AND deleted_at IS NULL`,
      [req.params.id, req.user!.sub],
    );
    if (!result.rows[0]) return next(new ApiError(404, 'Cliente não encontrado', 'NOT_FOUND'));
    res.json({ success: true, customer: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/customers/:id
router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  let phoneForDup: string | null | undefined;
  let emailForDup: string | null | undefined;
  try {
    const body = CustomerSchema.partial().omit({ id: true }).parse(req.body);
    if (requiresRegistrationData(req) && !body.registration_data)
      return next(new ApiError(400, 'Informe os dados cadastrais obrigatórios.', 'REGISTRATION_REQUIRED'));
    if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== '') {
      const phoneValidation = assertValidBrPhoneOrEmpty(body.phone);
      if (!phoneValidation.ok || !/^[\d\s()+-]+$/.test(body.phone))
        return next(new ApiError(400, phoneValidation.ok ? 'Informe um telefone brasileiro válido com DDD.' : phoneValidation.message, 'VALIDATION_ERROR'));
    }
    phoneForDup = body.phone;
    emailForDup = body.email;
    const fields = Object.entries(body).filter(([, v]) => v !== undefined);
    if (fields.length === 0)
      return next(new ApiError(400, 'Nenhum campo para atualizar', 'EMPTY_UPDATE'));
    const own = await ownContactError(
      req.user!.sub,
      body.phone === undefined ? undefined : body.phone,
      body.email === undefined ? undefined : body.email,
    );
    if (own) return next(new ApiError(400, own, 'OWN_CONTACT'));
    if (body.phone !== undefined) {
      const duplicate = await activeCustomerWithSamePhone(req.user!.sub, body.phone, req.params.id);
      if (duplicate) return next(duplicatePhoneError(duplicate));
    }
    if (body.email !== undefined) {
      const duplicate = await activeCustomerWithSameEmail(req.user!.sub, body.email, req.params.id);
      if (duplicate) return next(duplicateEmailError(duplicate));
    }

    const setClause = fields
      .map(([k], i) => ((k === 'notes' || k === 'registration_data') ? `${k} = $${i + 3}::jsonb` : `${k} = $${i + 3}`))
      .join(', ');
    const values = fields.map(([k, v]) => {
      if (k === 'notes' || k === 'registration_data') return JSON.stringify(v);
      if (k === 'email' && typeof v === 'string') return normalizeEmail(v);
      return v;
    });

    const result = await query(
      `UPDATE customers SET ${setClause}
        WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL
        RETURNING ${CUSTOMER_COLUMNS}`,
      [req.params.id, req.user!.sub, ...values],
    );
    if (!result.rows[0]) return next(new ApiError(404, 'Cliente não encontrado', 'NOT_FOUND'));
    const customer = result.rows[0];
    let link_notice: string | undefined;
    if (body.phone !== undefined || body.email !== undefined) {
      customer.linked_user_id = await linkCustomer(customer.id);
      link_notice = customer.linked_user_id
        ? 'conta encontrada e vinculada'
        : 'ainda não tem conta no Fiado Pro';
    }
    res.json({ success: true, customer, ...(link_notice ? { link_notice } : {}) });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    const uniqueError = await uniqueViolationError(
      err,
      req.user!.sub,
      phoneForDup,
      emailForDup,
      req.params.id,
    );
    if (uniqueError) return next(uniqueError);
    next(err);
  }
});

// POST /api/customers/:id/status — inativação preserva o histórico e o vínculo.
router.post('/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  const plan = await getUserPlan(req.user!.sub);
  const client = await getClient();
  try {
    const body = z.object({ isActive: z.boolean() }).strict().parse(req.body);
    const userId = req.user!.sub;
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const found = await client.query(
      `SELECT id, is_active FROM customers
        WHERE id=$1 AND owner_user_id=$2 AND deleted_at IS NULL FOR UPDATE`,
      [req.params.id, userId],
    );
    if (!found.rows[0]) throw new ApiError(404, 'Cliente não encontrado.', 'NOT_FOUND');
    if (body.isActive && found.rows[0].is_active === false) await assertCanAddCustomers(userId, 1, plan, (sql, params) => client.query(sql, params));
    const result = await client.query(
      `UPDATE customers SET is_active=$3, updated_at=NOW()
        WHERE id=$1 AND owner_user_id=$2 AND deleted_at IS NULL RETURNING id, is_active`,
      [req.params.id, userId, body.isActive],
    );
    await client.query('COMMIT');
    res.json({ success: true, customer: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (err instanceof z.ZodError) return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  } finally { client.release(); }
});

// DELETE /api/customers/:id — soft delete; vinculados só podem ser inativados.
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const linked = await client.query(
      `SELECT linked_user_id
         FROM customers
        WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL FOR UPDATE`,
      [req.params.id, req.user!.sub],
    );
    if (!linked.rows[0]) throw new ApiError(404, 'Cliente não encontrado.', 'NOT_FOUND');
    let acceptedInvite = false;
    if (!linked.rows[0].linked_user_id) {
      const inviteTable = await client.query(`SELECT to_regclass('public.customer_invites') IS NOT NULL AS exists`);
      if (inviteTable.rows[0]?.exists) {
        const invite = await client.query(`SELECT 1 FROM customer_invites WHERE customer_id=$1 AND status='used' LIMIT 1`, [req.params.id]);
        acceptedInvite = Boolean(invite.rows[0]);
      }
    }
    if (linked.rows[0].linked_user_id || acceptedInvite) {
      throw new ApiError(409, 'Este cliente tem uma conta Fiado Pro vinculada. Inative o cliente para preservar o histórico.', 'LINKED_CUSTOMER_DELETE_BLOCKED');
    }
    const result = await client.query(
      `UPDATE customers SET deleted_at = NOW()
        WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL
        RETURNING id`,
      [req.params.id, req.user!.sub],
    );
    if (!result.rows[0]) throw new ApiError(404, 'Cliente não encontrado', 'NOT_FOUND');
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    next(err);
  } finally { client.release(); }
});

export default router;

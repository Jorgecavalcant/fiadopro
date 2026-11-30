import { Router, type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { getClient, query } from '../config/database.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import { normalizeEmail } from '../utils/normalizeEmail.js';
import { normalizePhone } from '../utils/phone.js';

const router = Router();
const publicRouter = Router();
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const createIpLimiter = createLimiter(10, 60 * 60 * 1000);
const createAccountLimiter = createLimiter(
  5,
  24 * 60 * 60 * 1000,
  (req) => (req as AuthRequest).user?.sub ?? 'unauthenticated',
);
const publicIpLimiter = createLimiter(30, 60 * 60 * 1000);
const CreateSchema = z.object({
  customerId: z.string().uuid(),
  recipientType: z.enum(['email', 'phone']),
});
const ConsumeSchema = z.object({ idToken: z.string().min(20).max(8192), consent: z.literal(true) });
const PUBLIC_INVALID = { error: { code: 'INVITE_INVALID', message: 'Este convite não é válido.' } };
const PUBLIC_EXPIRED = {
  error: { code: 'INVITE_EXPIRED', message: 'O prazo de validade terminou.' },
};
const PUBLIC_USED = {
  error: {
    code: 'INVITE_ALREADY_USED',
    message: 'Este convite já foi usado e não pode ser reutilizado.',
  },
};
const PUBLIC_CONTACT_CONFLICT = {
  error: {
    code: 'INVITE_CONTACT_CONFLICT',
    message:
      'Não foi possível concluir com esta conta. Confira se ela corresponde ao e-mail convidado e tente entrar novamente.',
  },
};

function contactKey(): string {
  return process.env.INVITE_CONTACT_HMAC_SECRET || process.env.JWT_SECRET || '';
}

export function hashInviteToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function digestInviteContact(type: 'email' | 'phone', contact: string): string {
  const normalized = type === 'email' ? normalizeEmail(contact) : normalizePhone(contact);
  const secret = contactKey();
  if (!secret) throw new Error('Invite contact digest secret is not configured');
  return crypto.createHmac('sha256', secret).update(`${type}:${normalized}`).digest('hex');
}

export function maskRecipient(type: 'email' | 'phone', contact: string): string {
  if (type === 'email') {
    const [local = '', domain = ''] = normalizeEmail(contact).split('@');
    return `${local.slice(0, 1)}***@${domain.slice(0, 1)}***`;
  }
  const digits = normalizePhone(contact);
  return `(**) *****-${digits.slice(-4)}`;
}

function rawTokenFrom(req: Request): string | null {
  const token = req.params.token;
  return typeof token === 'string' && /^[A-Za-z0-9_-]{40,100}$/.test(token) ? token : null;
}

router.post(
  '/',
  requireAuth,
  createIpLimiter,
  createAccountLimiter,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    const parsed = CreateSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: 'VALIDATION_ERROR', message: 'Confira os dados do convite.' } });
    if (parsed.data.recipientType !== 'email') {
      return res.status(400).json({
        error: {
          code: 'INVITE_CONTACT_UNVERIFIABLE',
          message:
            'Convites por telefone ainda não podem confirmar o controle do número. Use um e-mail verificado.',
        },
      });
    }
    try {
      const token = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      let recipientSummary = '';
      const client = await getClient();
      try {
        await client.query('BEGIN');
        const lockedCustomer = await client.query(
          'SELECT id, email, phone, linked_user_id FROM customers WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL FOR UPDATE',
          [parsed.data.customerId, req.user!.sub],
        );
        const customer = lockedCustomer.rows[0] as
          | {
              id: string;
              email: string | null;
              phone: string | null;
              linked_user_id: string | null;
            }
          | undefined;
        const contact = parsed.data.recipientType === 'email' ? customer?.email : customer?.phone;
        if (!customer || customer.linked_user_id || !contact?.trim()) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            error: {
              code: 'INVITE_UNAVAILABLE',
              message: 'Este cliente não tem um contato disponível para convite.',
            },
          });
        }
        recipientSummary = maskRecipient(parsed.data.recipientType, contact);
        await client.query(
          "UPDATE customer_invites SET status = 'revoked' WHERE customer_id = $1 AND status = 'pending'",
          [customer.id],
        );
        await client.query(
          `INSERT INTO customer_invites
          (customer_id, inviter_user_id, recipient_type, recipient_summary, recipient_contact_digest, token_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            customer.id,
            req.user!.sub,
            parsed.data.recipientType,
            recipientSummary,
            digestInviteContact(parsed.data.recipientType, contact),
            hashInviteToken(token),
            expiresAt,
          ],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      return res.status(201).json({
        link: `https://www.fiadopro.com.br/convite/${token}`,
        expiresAt: expiresAt.toISOString(),
        recipientSummary,
        usage: 'one_time',
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        return res.status(409).json(PUBLIC_CONTACT_CONFLICT);
      }
      return next(error);
    }
  },
);

publicRouter.get(
  '/:token',
  publicIpLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    const token = rawTokenFrom(req);
    if (!token) return res.status(400).json(PUBLIC_INVALID);
    try {
      const result = await query(
        `SELECT status, expires_at, recipient_summary FROM customer_invites WHERE token_hash = $1`,
        [hashInviteToken(token)],
      );
      const invite = result.rows[0] as
        { status: string; expires_at: Date | string; recipient_summary: string } | undefined;
      if (!invite || invite.status === 'revoked') return res.status(400).json(PUBLIC_INVALID);
      if (invite.status === 'used') return res.status(409).json(PUBLIC_USED);
      if (new Date(invite.expires_at).getTime() <= Date.now())
        return res.status(410).json(PUBLIC_EXPIRED);
      return res.json({
        status: 'valid',
        expiresAt: new Date(invite.expires_at).toISOString(),
        recipientSummary: invite.recipient_summary,
      });
    } catch (error) {
      return next(error);
    }
  },
);

publicRouter.post(
  '/:token/consume',
  publicIpLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    const token = rawTokenFrom(req);
    const parsed = ConsumeSchema.safeParse(req.body);
    if (!token || !parsed.success) return res.status(400).json(PUBLIC_INVALID);
    try {
      const publicStatus = await query(
        'SELECT status, expires_at FROM customer_invites WHERE token_hash = $1',
        [hashInviteToken(token)],
      );
      const publicInvite = publicStatus.rows[0] as
        { status: string; expires_at: Date | string } | undefined;
      if (!publicInvite || publicInvite.status === 'revoked')
        return res.status(400).json(PUBLIC_INVALID);
      if (publicInvite.status === 'used') return res.status(409).json(PUBLIC_USED);
      if (new Date(publicInvite.expires_at).getTime() <= Date.now())
        return res.status(410).json(PUBLIC_EXPIRED);
      let ticket;
      try {
        ticket = await googleClient.verifyIdToken({
          idToken: parsed.data.idToken,
          audience: process.env.GOOGLE_CLIENT_ID,
        });
      } catch {
        return res.status(400).json(PUBLIC_INVALID);
      }
      const google = ticket.getPayload();
      if (!google?.email || google.email_verified !== true || !google.sub)
        return res.status(400).json(PUBLIC_INVALID);
      const email = normalizeEmail(google.email);
      const client = await getClient();
      let resultUser: { id: string; email: string; full_name: string | null } | undefined;
      try {
        await client.query('BEGIN');
        const inviteOwner = await client.query(
          `SELECT customer_id FROM customer_invites WHERE token_hash = $1`,
          [hashInviteToken(token)],
        );
        const customerId = (inviteOwner.rows[0] as { customer_id: string } | undefined)
          ?.customer_id;
        if (!customerId) {
          await client.query('ROLLBACK');
          return res.status(400).json(PUBLIC_INVALID);
        }
        const lockedCustomer = await client.query(
          `SELECT id, linked_user_id FROM customers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
          [customerId],
        );
        if (lockedCustomer.rows.length !== 1) {
          await client.query('ROLLBACK');
          return res.status(409).json(PUBLIC_CONTACT_CONFLICT);
        }
        const inviteResult = await client.query(
          `SELECT id, customer_id, recipient_type, recipient_contact_digest, status, expires_at
           FROM customer_invites WHERE token_hash = $1 FOR UPDATE`,
          [hashInviteToken(token)],
        );
        const invite = inviteResult.rows[0] as
          | {
              id: string;
              customer_id: string;
              recipient_type: 'email' | 'phone';
              recipient_contact_digest: string;
              status: string;
              expires_at: Date | string;
            }
          | undefined;
        if (!invite || invite.status === 'revoked') {
          await client.query('ROLLBACK');
          return res.status(400).json(PUBLIC_INVALID);
        }
        if (invite.status === 'used') {
          await client.query('ROLLBACK');
          return res.status(409).json(PUBLIC_USED);
        }
        if (new Date(invite.expires_at).getTime() <= Date.now()) {
          await client.query('ROLLBACK');
          return res.status(410).json(PUBLIC_EXPIRED);
        }
        if (lockedCustomer.rows[0].linked_user_id) {
          await client.query('ROLLBACK');
          return res.status(409).json(PUBLIC_CONTACT_CONFLICT);
        }
        const suppliedDigest = digestInviteContact('email', email);
        const isEmailMatch =
          invite.recipient_type === 'email' &&
          crypto.timingSafeEqual(
            Buffer.from(invite.recipient_contact_digest),
            Buffer.from(suppliedDigest),
          );
        const existing = await client.query(
          'SELECT id FROM users WHERE lower(email) = lower($1) OR google_id = $2',
          [email, google.sub],
        );
        if (!isEmailMatch || existing.rows.length) {
          await client.query('ROLLBACK');
          return res.status(409).json(PUBLIC_CONTACT_CONFLICT);
        }
        const created = await client.query(
          `INSERT INTO users (email, full_name, avatar_url, google_id, consent_at)
         VALUES ($1, $2, $3, $4, NOW()) RETURNING id, email, full_name`,
          [email, google.name || email, google.picture || null, google.sub],
        );
        resultUser = created.rows[0] as { id: string; email: string; full_name: string | null };
        const linked = await client.query(
          `UPDATE customers SET linked_user_id = $1
          WHERE id = $2 AND linked_user_id IS NULL AND deleted_at IS NULL`,
          [resultUser.id, invite.customer_id],
        );
        if (linked.rowCount !== 1) {
          await client.query('ROLLBACK');
          return res.status(409).json(PUBLIC_CONTACT_CONFLICT);
        }
        const used = await client.query(
          `UPDATE customer_invites SET status = 'used', used_at = NOW(), used_by_user_id = $1
          WHERE id = $2 AND status = 'pending' AND expires_at > NOW()`,
          [resultUser.id, invite.id],
        );
        if (used.rowCount !== 1) {
          await client.query('ROLLBACK');
          return res.status(409).json(PUBLIC_USED);
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      if (!resultUser) return res.status(400).json(PUBLIC_INVALID);
      const { signToken, setAuthCookie } = await import('../utils/jwt.js');
      setAuthCookie(res, signToken({ sub: resultUser.id, email: resultUser.email }));
      return res.status(201).json({
        success: true,
        linked: true,
        user: { id: resultUser.id, email: resultUser.email, full_name: resultUser.full_name },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        return res.status(409).json(PUBLIC_CONTACT_CONFLICT);
      }
      return next(error);
    }
  },
);

export default router;
export { publicRouter as publicCustomerInvitesRouter };

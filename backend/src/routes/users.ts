import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { query } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { clearAuthCookie } from '../utils/jwt.js';
import { assertValidBrPhoneOrEmpty } from '../utils/phone.js';
import { sendAccountDeletionEmail } from '../services/email.js';
import {
  confirmAccountDeletion,
  confirmImmediateDeletion,
  purgeUserDataNow,
} from '../services/accountPurge.js';
import { PixSettings } from '../domain/pix.js';
import { RegistrationDataSchema } from '../domain/registrationData.js';
import { isLastActiveAdmin, LAST_ADMIN_DELETE_MESSAGE } from '../services/lastAdmin.js';

const router = Router();
const VALID_BR_DDDS = new Set([11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99]);

function isValidProfileMobile(phone: string | null | undefined) {
  if (!phone?.trim()) return true;
  const digits = phone.replace(/\D/g, '').replace(/^55(?=\d{11}$)/, '');
  return digits.length === 11 && digits[2] === '9' && VALID_BR_DDDS.has(Number(digits.slice(0, 2)));
}

const UpdateProfileSchema = z.object({
  registration_data: RegistrationDataSchema.optional(),
  full_name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  default_interest_rate: z.coerce.number().min(0).max(20).optional(),
  pix_key: z.string().trim().max(140).refine((value) => value.length >= 3 && !/\s/.test(value), 'Informe uma chave Pix válida.').optional().nullable(),
  avatar_url: z.string().url().max(500).optional().nullable(),
});

// PATCH /api/users/me — atualizar perfil (revincula clientes se telefone mudou)
router.patch('/me', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = UpdateProfileSchema.parse(req.body);
    if (req.headers?.['x-registration-flow'] === 'v1' && !body.registration_data)
      return next(new ApiError(400, 'Informe os dados cadastrais obrigatórios.', 'REGISTRATION_REQUIRED'));
    if (body.phone !== undefined) {
      if (!isValidProfileMobile(body.phone))
        return next(new ApiError(400, 'Informe um celular válido com DDD no formato (DD) 9XXXX-XXXX.', 'VALIDATION_ERROR'));
      const phoneValidation = assertValidBrPhoneOrEmpty(body.phone);
      if (!phoneValidation.ok)
        return next(new ApiError(400, phoneValidation.message, 'VALIDATION_ERROR'));
      body.phone = phoneValidation.normalized === '' ? null : phoneValidation.normalized;
    }
    const fields = Object.entries(body).filter(([, v]) => v !== undefined);
    if (fields.length === 0)
      return next(new ApiError(400, 'Nenhum campo para atualizar', 'EMPTY_UPDATE'));

    const setClause = fields.map(([k], i) => `${k} = $${i + 2}${k === 'registration_data' ? '::jsonb' : ''}`).join(', ');
    const phoneChanged = body.phone !== undefined;
    const pixIndex = fields.findIndex(([key]) => key === 'pix_key');
    const pixReset = pixIndex < 0 ? '' : ['pix_key_type', 'pix_receiver_name', 'pix_receiver_city'].map(column => `, ${column} = CASE WHEN pix_key IS DISTINCT FROM $${pixIndex + 2} THEN NULL ELSE ${column} END`).join('');
    // Trocar telefone limpa a verificação — celular só vincula se verificado (confirm-email) ou se o e-mail também bater.
    const result = await query(
      `UPDATE users SET ${setClause}${phoneChanged ? ', phone_verified_at = NULL' : ''}${pixReset}
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING id, email, full_name, phone, address, pix_key, default_interest_rate, avatar_url, role, registration_data`,
      [req.user!.sub, ...fields.map(([k, v]) => k === 'registration_data' ? JSON.stringify(v) : v)],
    );
    if (!result.rows[0]) return next(new ApiError(404, 'Usuario nao encontrado', 'USER_NOT_FOUND'));

    if (phoneChanged) {
      const { relinkCustomersForUser } = await import('../services/linking.js');
      await relinkCustomersForUser(req.user!.sub);
    }
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

// Cadastro Pix separado para preservar o contrato legado de perfil.
router.get('/me/pix', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query('SELECT pix_key_type, pix_key, pix_receiver_name, pix_receiver_city FROM users WHERE id = $1 AND deleted_at IS NULL', [req.user!.sub]);
    const row = result.rows[0];
    if (!row) return next(new ApiError(404, 'Usuário não encontrado', 'USER_NOT_FOUND'));
    res.json({ success: true, pix: row.pix_key_type ? { type: row.pix_key_type, key: row.pix_key, receiverName: row.pix_receiver_name, receiverCity: row.pix_receiver_city } : null });
  } catch (err) { next(err); }
});
router.put('/me/pix', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const pix = PixSettings.parse(req.body);
    const result = await query('UPDATE users SET pix_key_type = $2, pix_key = $3, pix_receiver_name = $4, pix_receiver_city = $5 WHERE id = $1 AND deleted_at IS NULL RETURNING id', [req.user!.sub, pix.type, pix.key, pix.receiverName, pix.receiverCity]);
    if (!result.rows[0]) return next(new ApiError(404, 'Usuário não encontrado', 'USER_NOT_FOUND'));
    res.json({ success: true, pix });
  } catch (err) {
    if (err instanceof z.ZodError) return next(new ApiError(400, 'Dados Pix inválidos.', 'VALIDATION_ERROR'));
    next(err);
  }
});

const DeleteAccountSchema = z.object({
  mode: z.enum(['scheduled', 'immediate']).optional().default('scheduled'),
  confirmation: z.string().optional(),
  password: z.string().optional(),
  reason: z.string().optional(),
});

// DELETE /api/users/me
router.delete('/me', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = DeleteAccountSchema.parse(req.body);
    const userId = req.user!.sub;

    const result = await query(
      'SELECT id, email, full_name, password_hash FROM users WHERE id = $1 AND deleted_at IS NULL',
      [userId],
    );
    const user = result.rows[0];
    if (!user) return next(new ApiError(404, 'Usuario nao encontrado', 'USER_NOT_FOUND'));

    const confirmation = body.confirmation ?? body.password ?? '';
    let passwordMatches = false;
    if (user.password_hash) {
      // immediate: password field is reauth; scheduled: confirmation carries the password (compat)
      const secret = body.mode === 'immediate' ? (body.password ?? '') : confirmation;
      passwordMatches = await bcrypt.compare(secret, user.password_hash);
    }

    if (body.mode === 'immediate') {
      const confirmationError = confirmImmediateDeletion(user, body.confirmation ?? '', passwordMatches);
      if (confirmationError) {
        const message = confirmationError === 'INVALID_PASSWORD'
          ? 'Senha incorreta'
          : 'Confirmacao invalida';
        return next(new ApiError(401, message, confirmationError));
      }
    } else {
      const confirmationError = confirmAccountDeletion(user, body.confirmation ?? '', passwordMatches);
      if (confirmationError) {
        const message = confirmationError === 'INVALID_PASSWORD'
          ? 'Senha incorreta'
          : 'Confirmacao invalida';
        return next(new ApiError(401, message, confirmationError));
      }
    }

    if (await isLastActiveAdmin(userId)) {
      return next(new ApiError(409, LAST_ADMIN_DELETE_MESSAGE, 'LAST_ADMIN'));
    }

    const hold = await query('SELECT legal_hold FROM users WHERE id = $1', [userId]);
    if (hold.rows[0]?.legal_hold === true) {
      const status = body.mode === 'immediate' ? 403 : 409;
      return next(new ApiError(
        status,
        'Esta conta está sob bloqueio judicial e não pode ser encerrada até um administrador liberar.',
        'LEGAL_HOLD',
      ));
    }

    await query(
      `UPDATE users SET
        deleted_at = NOW(),
        purge_after = ${body.mode === 'immediate' ? 'NOW()' : "NOW() + INTERVAL '30 days'"},
        deleted_reason = $1,
        cpf = NULL,
        registration_data = NULL,
        pix_key = NULL,
        pix_key_type = NULL,
        pix_receiver_name = NULL,
        pix_receiver_city = NULL,
        is_active = false,
        login_retained = true
       WHERE id = $2 AND deleted_at IS NULL`,
      [body.reason || null, userId],
    );

    try {
      await query('UPDATE password_reset_tokens SET used = true WHERE user_id = $1', [userId]);
    } catch (tokenErr) {
      const message = tokenErr instanceof Error ? tokenErr.message : String(tokenErr);
      console.error('[Fiado PRO] Falha ao invalidar tokens de redefinicao:', message);
    }

    if (body.mode === 'immediate') {
      await purgeUserDataNow(userId);
    }

    try {
      await sendAccountDeletionEmail(user.email, user.full_name);
    } catch (emailErr) {
      const message = emailErr instanceof Error ? emailErr.message : String(emailErr);
      console.error('[Fiado PRO] Falha ao enviar email de exclusao:', message);
    }

    clearAuthCookie(res);

    res.json({
      success: true,
      message: body.mode === 'immediate'
        ? 'Conta excluída imediatamente.'
        : 'Conta desativada. CPF e Pix saem agora. Dá para voltar em até 30 dias com o mesmo e-mail.',
    });
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR'));
    next(err);
  }
});

export default router;

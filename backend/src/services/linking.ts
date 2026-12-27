import { query } from '../config/database.js';
import { normalizePhone } from '../utils/phone.js';

export { normalizePhone };

export async function ensureAdminRole(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  if (!adminEmail) {
    return;
  }

  try {
    await query(
      'UPDATE users SET role = $1 WHERE lower(email) = lower($2) AND deleted_at IS NULL AND is_active = TRUE',
      ['admin', adminEmail],
    );
  } catch (error) {
    console.warn('Unable to ensure admin role', error);
  }
}

export async function linkCustomer(customerId: string): Promise<string | null> {
  const customerResult = await query(
    'SELECT id, owner_user_id, email, phone, linked_user_id FROM customers WHERE id = $1 AND deleted_at IS NULL',
    [customerId],
  );
  const customer = customerResult.rows[0];

  if (!customer) {
    return null;
  }

  const email = typeof customer.email === 'string' ? customer.email.trim() : '';
  const ownerUserId = customer.owner_user_id;

  let emailUser: string | null = null;
  if (email !== '') {
    const emailResult = await query(
      `SELECT id FROM users
       WHERE lower(email) = lower($1) AND id <> $2 AND deleted_at IS NULL AND is_active = TRUE
         AND (email_confirmation_required = FALSE OR email_confirmed_at IS NOT NULL)
       LIMIT 1`,
      [email, ownerUserId],
    );
    emailUser = emailResult.rows[0]?.id ?? null;
  }

  // Telefone não é prova de posse: phone_verified_at não tem fluxo de
  // verificação real. Matches por telefone permanecem sem vínculo automático.
  const target = emailUser;

  if (!target) {
    return null;
  }

  await query('UPDATE customers SET linked_user_id = $1 WHERE id = $2 AND deleted_at IS NULL', [target, customer.id]);
  return target;
}

export async function relinkCustomersForUser(userId: string): Promise<number> {
  const userResult = await query(
    'SELECT email, email_confirmation_required, email_confirmed_at FROM users WHERE id = $1',
    [userId],
  );
  const user = userResult.rows[0];

  if (!user) {
    return 0;
  }

  const email = typeof user.email === 'string' ? user.email.trim() : '';
  const emailVerified =
    user.email_confirmation_required === false || user.email_confirmed_at != null;
  const emailParam = emailVerified && email !== '' ? email : null;

  const customersResult = await query(
    'SELECT id FROM customers WHERE linked_user_id IS NULL AND deleted_at IS NULL AND owner_user_id <> $1 AND $2::text IS NOT NULL AND lower(email) = lower($2)',
    [userId, emailParam],
  );

  let count = 0;
  for (const customer of customersResult.rows) {
    if (await linkCustomer(customer.id)) {
      count += 1;
    }
  }

  return count;
}

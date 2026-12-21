import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { query, getClient } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { getBillingProvider, type BillingPlan } from '../services/paymentProvider.js';
import { expireCheckoutSession, verifyStripeEvent } from '../services/stripe.js';
import { adPolicyFor, getUserPlan, maxReportMonths, publicPlanPrices } from '../services/plans.js';
import { countActiveCustomers, maxFor } from '../services/planLimits.js';

const router = Router();

const TRIAL_DAYS = 10;
export const CHECKOUT_TRIAL_DAYS = TRIAL_DAYS;

// GET /api/billing/status
export async function getStatusHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub;
    const plan = await getUserPlan(userId);
    const [activeCustomerCount, maxCustomers] = await Promise.all([
      countActiveCustomers(userId),
      Promise.resolve(maxFor(plan, 'customers')),
    ]);
    const result = await query(
      'SELECT plan, status, current_period_end, canceled_at, provider, stripe_customer_id, stripe_subscription_id, cancel_at_period_end FROM subscriptions WHERE user_id = $1',
      [userId],
    );
    const sub = result.rows[0] || null;

    res.json({
      success: true,
      plan,
      activeCustomerCount,
      maxCustomers,
      status: sub?.status ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      canceledAt: sub?.canceled_at ?? null,
      canCancel: Boolean(sub?.stripe_subscription_id),
      billingProvider: sub?.provider ?? null,
      subscriptionState: sub?.status ?? null,
      cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
      maxReportMonths: maxReportMonths(plan),
      ...(req.headers['x-fiado-platform'] === 'android' ? {} : { prices: publicPlanPrices() }),
      adPolicy: adPolicyFor(plan),
    });
  } catch (err) {
    next(err);
  }
}

export async function checkoutHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const schema = z.object({ plan: z.enum(['monthly', 'annual']) });
    const { plan } = schema.parse(req.body) as { plan: BillingPlan };
    const user = await query('SELECT id, email FROM users WHERE id = $1 AND deleted_at IS NULL', [
      req.user!.sub,
    ]);
    const account = user.rows[0] as { id: string; email: string } | undefined;
    if (!account) return next(new ApiError(404, 'Conta não encontrada', 'USER_NOT_FOUND'));
    const client = await getClient();
    let attempt: { error: ApiError | null };
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [account.id]);
      const active = await client.query(
        `SELECT stripe_subscription_id FROM subscriptions WHERE user_id = $1
         AND (status IN ('active', 'trialing', 'past_due') OR current_period_end > NOW()) LIMIT 1`,
        [account.id],
      );
      if (active.rows.length) {
        attempt = {
          error: new ApiError(
            409,
            'Já existe uma assinatura para esta conta',
            'SUBSCRIPTION_EXISTS',
          ),
        };
      } else {
        const pending = await client.query(
          'SELECT plan, stripe_session_id, created_at FROM billing_checkout_attempts WHERE user_id = $1 FOR UPDATE',
          [account.id],
        );
        let canCreate = true;
        if (pending.rows[0]) {
          const pendingAttempt = pending.rows[0] as {
            stripe_session_id?: string | null;
            created_at?: Date | string;
          };
          const pendingSessionId = pendingAttempt.stripe_session_id;
          if (!pendingSessionId) {
            canCreate =
              !pendingAttempt.created_at ||
              new Date(pendingAttempt.created_at).getTime() <= Date.now() - 35 * 60 * 1000;
          } else {
            try {
              await expireCheckoutSession(pendingSessionId);
            } catch {
              canCreate = false;
            }
          }
        }
        if (!canCreate) {
          attempt = {
            error: new ApiError(
              409,
              'Já existe uma tentativa de assinatura em andamento',
              'CHECKOUT_IN_PROGRESS',
            ),
          };
        } else {
          if (pending.rows[0])
            await client.query('DELETE FROM billing_checkout_attempts WHERE user_id = $1', [
              account.id,
            ]);
          await client.query(
            `INSERT INTO billing_checkout_attempts (user_id, plan, created_at) VALUES ($1, $2, NOW())
             ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, stripe_session_id = NULL, created_at = NOW()`,
            [account.id, plan],
          );
          attempt = { error: null };
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* transaction ended */
      }
      throw err;
    } finally {
      client.release();
    }
    if (attempt.error) return next(attempt.error);
    try {
      const checkout = await getBillingProvider().createCheckout({
        userId: account.id,
        email: account.email,
        plan,
      });
      await query(
        'UPDATE billing_checkout_attempts SET stripe_session_id = $1 WHERE user_id = $2',
        [checkout.sessionId, account.id],
      );
      return res.json({ success: true, url: checkout.url });
    } catch (err) {
      await query('DELETE FROM billing_checkout_attempts WHERE user_id = $1', [account.id]);
      throw err;
    }
  } catch (err) {
    if (err instanceof z.ZodError)
      return next(new ApiError(400, 'Escolha um plano disponível', 'INVALID_PLAN'));
    if (err instanceof Error && err.message.includes('indisponível')) {
      return next(
        new ApiError(
          503,
          'Assinaturas ainda não estão disponíveis neste ambiente',
          'BILLING_NOT_CONFIGURED',
        ),
      );
    }
    return next(err);
  }
}

export async function portalHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await query('SELECT stripe_customer_id FROM subscriptions WHERE user_id = $1', [
      req.user!.sub,
    ]);
    const customerId = result.rows[0]?.stripe_customer_id;
    if (!customerId)
      return next(new ApiError(404, 'Não há assinatura para gerenciar', 'NO_SUBSCRIPTION'));
    const url = await getBillingProvider().createPortal({ customerId });
    return res.json({ success: true, url });
  } catch (err) {
    next(err);
  }
}

type SqlRunner = (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;

type StripeSubscriptionLike = {
  id: string;
  customer: string | { id: string };
  status: string;
  current_period_start?: number;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  canceled_at?: number | null;
  metadata?: Record<string, string>;
  items?: { data?: Array<{ price?: { id?: string } }> };
};

function unixDate(value?: number | null): Date | null {
  return value ? new Date(value * 1000) : null;
}

async function saveStripeSubscription(
  sql: SqlRunner,
  sub: StripeSubscriptionLike,
  fallbackUserId?: string,
  eventTime?: Date,
) {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const existing = await sql(
    'SELECT user_id, stripe_subscription_id, current_period_end FROM subscriptions WHERE stripe_subscription_id = $1 OR stripe_customer_id = $2 LIMIT 1',
    [sub.id, customerId],
  );
  const stored = existing.rows[0] as
    | {
        user_id?: string;
        stripe_subscription_id?: string;
        current_period_end?: Date | string | null;
      }
    | undefined;
  const userId = stored?.user_id || fallbackUserId || sub.metadata?.internal_user_id;
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) return;
  const active = ['active', 'trialing'].includes(sub.status);
  const sameSubscription = stored?.stripe_subscription_id === sub.id;
  const storedPeriodEnd =
    sameSubscription && stored?.current_period_end
      ? new Date(stored.current_period_end).getTime()
      : null;
  const effectivePeriodEnd = sub.current_period_end
    ? sub.current_period_end * 1000
    : storedPeriodEnd;
  const periodExpired = effectivePeriodEnd !== null && effectivePeriodEnd <= Date.now();
  const retainedPaidPeriod =
    ['past_due', 'canceled'].includes(sub.status) && effectivePeriodEnd !== null && !periodExpired;
  const plan = (active || retainedPaidPeriod) && !periodExpired ? 'PRO' : 'FREE';
  const priceId = sub.items?.data?.[0]?.price?.id;
  const allowedPriceIds = [
    process.env.STRIPE_PRO_MONTHLY_PRICE_ID,
    process.env.STRIPE_PRO_ANNUAL_PRICE_ID,
  ].filter(Boolean);
  if (!priceId || !allowedPriceIds.includes(priceId)) return;
  if (!(existing.rows[0] as { user_id?: string } | undefined)?.user_id) {
    const validUser = await sql('SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL', [
      userId,
    ]);
    if (!validUser.rows.length) return;
  }
  await sql(
    `INSERT INTO subscriptions (user_id, plan, status, provider, stripe_customer_id, stripe_subscription_id,
       stripe_price_id, current_period_start, current_period_end, canceled_at, cancel_at_period_end, stripe_sync_at)
     VALUES ($1, $2, $3, 'stripe', $4, $5, $6, $7, $8, $9, $10, NOW())
     ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, status = EXCLUDED.status, provider = 'stripe',
       stripe_customer_id = EXCLUDED.stripe_customer_id, stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       stripe_price_id = EXCLUDED.stripe_price_id,
      current_period_start = CASE WHEN subscriptions.stripe_subscription_id = EXCLUDED.stripe_subscription_id THEN COALESCE(EXCLUDED.current_period_start, subscriptions.current_period_start) ELSE EXCLUDED.current_period_start END,
      current_period_end = CASE WHEN subscriptions.stripe_subscription_id = EXCLUDED.stripe_subscription_id THEN COALESCE(EXCLUDED.current_period_end, subscriptions.current_period_end) ELSE EXCLUDED.current_period_end END,
       canceled_at = EXCLUDED.canceled_at, cancel_at_period_end = EXCLUDED.cancel_at_period_end, stripe_sync_at = COALESCE($11, NOW()), updated_at = NOW()`,
    [
      userId,
      plan,
      sub.status,
      customerId,
      sub.id,
      priceId,
      unixDate(sub.current_period_start),
      unixDate(sub.current_period_end),
      unixDate(sub.canceled_at),
      Boolean(sub.cancel_at_period_end),
      eventTime ?? null,
    ],
  );
}

export async function stripeWebhookHandler(req: Request, res: Response) {
  let event: ReturnType<typeof verifyStripeEvent>;
  try {
    event = verifyStripeEvent(
      req.body as Buffer,
      req.headers['stripe-signature'] as string | undefined,
    );
  } catch {
    return res
      .status(400)
      .json({ success: false, message: 'Não foi possível validar a notificação' });
  }
  try {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO billing_webhook_events (provider, event_id, event_name) VALUES ('stripe', $1, $2)
         ON CONFLICT (provider, event_id) DO NOTHING RETURNING event_id`,
        [event.id, event.type],
      );
      if (!inserted.rows.length) {
        await client.query('COMMIT');
        return res.status(200).json({ success: true, duplicate: true });
      }
      const object = event.data.object as unknown as Record<string, unknown>;
      if (event.type === 'checkout.session.expired' && typeof object.id === 'string') {
        await client.query('DELETE FROM billing_checkout_attempts WHERE stripe_session_id = $1', [
          object.id,
        ]);
      } else if (event.type.startsWith('customer.subscription.') && typeof object.id === 'string') {
        const maybeStored = await client.query(
          'SELECT status, stripe_sync_at FROM subscriptions WHERE stripe_subscription_id = $1',
          [object.id],
        );
        const stored = maybeStored.rows[0] as
          { status?: string; stripe_sync_at?: Date | string | null } | undefined;
        const eventTime = new Date((event.created || Math.floor(Date.now() / 1000)) * 1000);
        const currentSync = stored?.stripe_sync_at ? new Date(stored.stripe_sync_at) : null;
        if (currentSync && currentSync > eventTime) {
          // Ignora eventos antigos entregues depois de um snapshot mais novo.
        } else if (event.type === 'customer.subscription.deleted') {
          await saveStripeSubscription(
            client.query.bind(client),
            object as unknown as StripeSubscriptionLike,
            undefined,
            eventTime,
          );
        } else if (stored?.status !== 'canceled') {
          await saveStripeSubscription(
            client.query.bind(client),
            object as unknown as StripeSubscriptionLike,
            undefined,
            eventTime,
          );
        }
      } else if (
        event.type.startsWith('checkout.session.') &&
        ['paid', 'no_payment_required'].includes(String(object.payment_status)) &&
        object.subscription
      ) {
        const subscriptionId =
          typeof object.subscription === 'string'
            ? object.subscription
            : (object.subscription as { id: string }).id;
        const userId =
          typeof object.client_reference_id === 'string' ? object.client_reference_id : undefined;
        const sessionId = typeof object.id === 'string' ? object.id : undefined;
        if (sessionId)
          await client.query('DELETE FROM billing_checkout_attempts WHERE stripe_session_id = $1', [
            sessionId,
          ]);
        const stripe = (await import('../services/stripe.js')).stripeClient();
        const sub = (await stripe.subscriptions.retrieve(
          subscriptionId,
        )) as unknown as StripeSubscriptionLike;
        await saveStripeSubscription(
          client.query.bind(client),
          sub,
          userId,
          new Date((event.created || Math.floor(Date.now() / 1000)) * 1000),
        );
        if (userId)
          await client.query('DELETE FROM billing_checkout_attempts WHERE user_id = $1', [userId]);
      } else if (event.type === 'invoice.paid' || event.type === 'invoice.payment_failed') {
        const invoice = object as {
          subscription?: string | { id: string };
          parent?: { subscription_details?: { subscription?: string | { id: string } } };
          customer?: string | { id: string };
        };
        const invoiceSubscription =
          invoice.subscription ?? invoice.parent?.subscription_details?.subscription;
        const customerId =
          typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
        if (customerId) {
          const eventTime = new Date((event.created || Math.floor(Date.now() / 1000)) * 1000);
          const subscriptionId =
            typeof invoiceSubscription === 'string' ? invoiceSubscription : invoiceSubscription?.id;
          const current = await client.query(
            `SELECT stripe_subscription_id, stripe_sync_at FROM subscriptions
             WHERE stripe_customer_id = $1 FOR UPDATE`,
            [customerId],
          );
          const currentSubscription = current.rows[0] as
            { stripe_subscription_id?: string; stripe_sync_at?: Date | string | null } | undefined;
          const currentSync = currentSubscription?.stripe_sync_at
            ? new Date(currentSubscription.stripe_sync_at)
            : null;
          const invoiceMatchesSubscription =
            Boolean(subscriptionId) &&
            currentSubscription?.stripe_subscription_id === subscriptionId;
          if (
            current.rows.length &&
            invoiceMatchesSubscription &&
            (!currentSync || currentSync <= eventTime)
          ) {
            if (event.type === 'invoice.payment_failed') {
              await client.query(
                `UPDATE subscriptions SET status = 'past_due',
              plan = CASE WHEN current_period_end IS NULL OR current_period_end <= NOW() THEN 'FREE' ELSE plan END,
              stripe_sync_at = $2, updated_at = NOW() WHERE stripe_customer_id = $1`,
                [customerId, eventTime],
              );
            } else if (invoiceSubscription) {
              const stripe = (await import('../services/stripe.js')).stripeClient();
              const sub = (await stripe.subscriptions.retrieve(
                subscriptionId!,
              )) as unknown as StripeSubscriptionLike;
              await saveStripeSubscription(client.query.bind(client), sub, undefined, eventTime);
            }
          }
        }
      }
      await client.query('COMMIT');
      return res.status(200).json({ success: true, duplicate: false });
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* transaction ended */
      }
      throw err;
    } finally {
      client.release();
    }
  } catch {
    return res.status(500).json({ success: false });
  }
}

// Assinaturas legadas permanecem somente como histórico; novas compras são Stripe.

// Only the deliberately public sellable price catalogue; no account or provider data.
router.get('/prices', (_req, res) => res.json({ success: true, prices: publicPlanPrices() }));
router.get('/status', requireAuth, getStatusHandler);
router.post('/checkout', requireAuth, checkoutHandler);
router.post('/portal', requireAuth, portalHandler);
router.post('/webhook/stripe', stripeWebhookHandler);

export default router;

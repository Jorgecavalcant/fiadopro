import Stripe from 'stripe';
import type { BillingPlan } from './paymentProvider.js';

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Stripe indisponível');
  return new Stripe(key);
}

function priceIdFor(plan: BillingPlan): string {
  const id =
    plan === 'monthly'
      ? process.env.STRIPE_PRO_MONTHLY_PRICE_ID
      : process.env.STRIPE_PRO_ANNUAL_PRICE_ID;
  if (!id || !/^price_[A-Za-z0-9_]+$/.test(id)) throw new Error('Plano indisponível');
  return id;
}

export async function createCheckoutUrl(input: {
  userId: string;
  email: string;
  plan: BillingPlan;
}) {
  const stripe = stripeClient();
  const origin = process.env.PUBLIC_APP_URL || 'https://www.fiadopro.com.br';
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
    client_reference_id: input.userId,
    customer_email: input.email,
    line_items: [{ price: priceIdFor(input.plan), quantity: 1 }],
    subscription_data: { trial_period_days: 10, metadata: { internal_user_id: input.userId } },
    metadata: { internal_user_id: input.userId },
    success_url: `${origin}/?billing=success`,
    cancel_url: `${origin}/?billing=cancelled`,
  });
  if (!session.url) throw new Error('Não foi possível iniciar a assinatura');
  return { url: session.url, sessionId: session.id };
}

export async function expireCheckoutSession(sessionId: string): Promise<void> {
  await stripeClient().checkout.sessions.expire(sessionId);
}

export async function createPortalUrl(input: { customerId: string }) {
  const session = await stripeClient().billingPortal.sessions.create({
    customer: input.customerId,
    return_url: `${process.env.PUBLIC_APP_URL || 'https://www.fiadopro.com.br'}/?billing=manage`,
  });
  return session.url;
}

export function verifyStripeEvent(payload: Buffer, signature: string | undefined): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error('Webhook indisponível');
  if (!signature) throw new Error('Assinatura ausente');
  return stripeClient().webhooks.constructEvent(payload, signature, secret);
}

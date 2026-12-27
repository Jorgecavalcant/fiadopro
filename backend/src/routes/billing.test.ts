import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';

const queryMock = vi.fn();
const clientQuery = vi.fn();
const clientRelease = vi.fn();
const getClient = vi.fn();
const createCheckout = vi.fn();
const createPortal = vi.fn();
const verifyStripeEvent = vi.fn();
const retrieveSubscription = vi.fn();
const expireCheckoutSession = vi.fn();
vi.mock('../config/database.js', () => ({
  query: (...args: unknown[]) => queryMock(...args),
  getClient: () => getClient(),
}));
vi.mock('../services/paymentProvider.js', () => ({
  getBillingProvider: () => ({ createCheckout, createPortal }),
}));
vi.mock('../services/stripe.js', () => ({
  verifyStripeEvent: (...args: unknown[]) => verifyStripeEvent(...args),
  expireCheckoutSession: (...args: unknown[]) => expireCheckoutSession(...args),
  stripeClient: () => ({
    subscriptions: { retrieve: (...args: unknown[]) => retrieveSubscription(...args) },
  }),
}));
vi.mock('../services/plans.js', () => ({
  adPolicyFor: () => 'fullscreen_and_top',
  getUserPlan: vi.fn().mockResolvedValue('FREE'),
  maxReportMonths: () => 6,
  publicPlanPrices: () => ({
    free: 0,
    pro: 27.96,
    monthly: 27.96,
    annual: 215.52,
    annualSavingsPercent: 36,
  }),
}));
vi.mock('../services/planLimits.js', () => ({
  countActiveCustomers: (...args: unknown[]) => countActiveCustomersMock(...args),
  maxFor: () => 20,
}));
const countActiveCustomersMock = vi.fn();
import {
  checkoutHandler,
  getStatusHandler,
  portalHandler,
  stripeWebhookHandler,
} from './billing.js';

function response(): Response {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
}

const user = { sub: '00000000-0000-4000-8000-000000000001', email: 'fake@example.test' };

describe('billing Stripe routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    countActiveCustomersMock.mockResolvedValue(14);
    process.env.STRIPE_PRO_MONTHLY_PRICE_ID = 'price_test_monthly';
    process.env.STRIPE_PRO_ANNUAL_PRICE_ID = 'price_test_annual';
    getClient.mockResolvedValue({ query: clientQuery, release: clientRelease });
    retrieveSubscription.mockImplementation(async (id: string) => ({
      id,
      customer: 'cus_fake_001',
      status: 'active',
      current_period_end: 1900864000,
      items: { data: [{ price: { id: 'price_test_monthly' } }] },
    }));
  });

  it('creates monthly and annual checkouts from the allowlisted plan and returns only the hosted URL', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ id: user.sub, email: user.email }] });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT stripe_subscription_id')) return { rows: [] };
      if (sql.includes('SELECT plan, stripe_session_id')) return { rows: [] };
      return { rows: [] };
    });
    createCheckout.mockResolvedValue({
      url: 'https://checkout.stripe.test/session',
      sessionId: 'cs_test_fake',
    });
    for (const plan of ['monthly', 'annual']) {
      if (plan === 'annual')
        queryMock.mockResolvedValueOnce({ rows: [{ id: user.sub, email: user.email }] });
      const res = response();
      await checkoutHandler(
        { user, body: { plan }, headers: {} } as never,
        res,
        (() => undefined) as never,
      );
      expect(createCheckout).toHaveBeenLastCalledWith({
        userId: user.sub,
        email: user.email,
        plan,
      });
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        url: 'https://checkout.stripe.test/session',
      });
    }
  });

  it('rejects checkout for missing accounts or existing subscriptions', async () => {
    const next = vi.fn();
    queryMock.mockResolvedValueOnce({ rows: [] });
    await checkoutHandler(
      { user, body: { plan: 'monthly' }, headers: {} } as never,
      response(),
      next,
    );
    expect(createCheckout).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'USER_NOT_FOUND' }));

    next.mockClear();
    queryMock.mockResolvedValueOnce({ rows: [{ id: user.sub, email: user.email }] });
    clientQuery.mockImplementation(async (sql: string) =>
      sql.includes('SELECT stripe_subscription_id')
        ? { rows: [{ stripe_subscription_id: 'sub_fake_existing' }] }
        : { rows: [] },
    );
    await checkoutHandler(
      { user, body: { plan: 'monthly' }, headers: {} } as never,
      response(),
      next,
    );
    expect(createCheckout).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'SUBSCRIPTION_EXISTS' }));
  });

  it('rejects unapproved plan IDs before creating a Checkout Session', async () => {
    const next = vi.fn();
    await checkoutHandler({ user, body: { plan: 'price_arbitrary' } } as never, response(), next);
    expect(createCheckout).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });

  it('does not open another account customer portal', async () => {
    queryMock.mockResolvedValue({ rows: [] });
    const next = vi.fn();
    await portalHandler({ user } as never, response(), next);
    expect(createPortal).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });

  it('omits prices and billing URLs from Android plan status', async () => {
    queryMock.mockImplementation(async (sql: string) => sql.includes('COUNT(*)')
      ? { rows: [{ total: 14 }] }
      : { rows: [] });
    const res = response();
    await getStatusHandler(
      { user, headers: { 'x-fiado-platform': 'android' } } as never,
      res,
      (() => undefined) as never,
    );
    const body = vi.mocked(res.json!).mock.calls[0][0] as Record<string, unknown>;
    expect(body).not.toHaveProperty('prices');
    expect(body).not.toHaveProperty('url');
    expect(body).toMatchObject({ activeCustomerCount: 14, maxCustomers: 20 });
    expect(countActiveCustomersMock).toHaveBeenCalledWith(user.sub);
  });

  it('rejects invalid Stripe signatures before database work', async () => {
    verifyStripeEvent.mockImplementation(() => {
      throw new Error('bad signature');
    });
    const res = response();
    await stripeWebhookHandler({ body: Buffer.from('{}'), headers: {} } as never, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(getClient).not.toHaveBeenCalled();
  });

  it('activates a valid subscription event and records its event id in the transaction', async () => {
    verifyStripeEvent.mockReturnValue({
      id: 'evt_fake_001',
      type: 'customer.subscription.created',
      data: {
        object: {
          id: 'sub_fake_001',
          customer: 'cus_fake_001',
          status: 'trialing',
          current_period_start: 1900000000,
          current_period_end: 1900864000,
          metadata: { internal_user_id: user.sub },
          items: { data: [{ price: { id: 'price_test_monthly' } }] },
        },
      },
    });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('RETURNING event_id')) return { rows: [{ event_id: 'evt_fake_001' }] };
      if (sql.startsWith('SELECT user_id')) return { rows: [] };
      if (sql.startsWith('SELECT id FROM users')) return { rows: [{ id: user.sub }] };
      return { rows: [] };
    });
    const res = response();
    await stripeWebhookHandler(
      { body: Buffer.from('{}'), headers: { 'stripe-signature': 'sig_fake' } } as never,
      res,
    );
    expect(clientQuery.mock.calls[0][0]).toBe('BEGIN');
    expect(
      clientQuery.mock.calls.some(([sql]) => String(sql).includes("VALUES ('stripe', $1, $2)")),
    ).toBe(true);
    expect(clientQuery.mock.calls.some(([sql]) => String(sql).includes('SELECT user_id'))).toBe(
      true,
    );
    expect(clientQuery.mock.calls.at(-1)?.[0]).toBe('COMMIT');
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('returns success for a duplicate event without applying effects twice', async () => {
    verifyStripeEvent.mockReturnValue({
      id: 'evt_fake_duplicate',
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_fake_001' } },
    });
    clientQuery.mockImplementation(async (sql: string) =>
      sql.includes('RETURNING event_id') ? { rows: [] } : { rows: [] },
    );
    const res = response();
    await stripeWebhookHandler(
      { body: Buffer.from('{}'), headers: { 'stripe-signature': 'sig_fake' } } as never,
      res,
    );
    expect(clientQuery).toHaveBeenCalledTimes(3);
    expect(clientQuery).toHaveBeenLastCalledWith('COMMIT');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true, duplicate: true });
  });

  it('records payment failure without removing access before the paid period ends', async () => {
    verifyStripeEvent.mockReturnValue({
      id: 'evt_fake_failed',
      created: 1900000000,
      type: 'invoice.payment_failed',
      data: { object: { customer: 'cus_fake_001', subscription: 'sub_fake_current' } },
    });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('RETURNING event_id')) return { rows: [{ event_id: 'evt_fake_failed' }] };
      if (sql.startsWith('SELECT stripe_subscription_id'))
        return {
          rows: [
            { stripe_subscription_id: 'sub_fake_current', stripe_sync_at: new Date('2029-12-01') },
          ],
        };
      return { rows: [] };
    });
    const res = response();
    await stripeWebhookHandler(
      { body: Buffer.from('{}'), headers: { 'stripe-signature': 'sig_fake' } } as never,
      res,
    );
    const failureUpdate = clientQuery.mock.calls.find(([sql]) =>
      String(sql).includes("status = 'past_due'"),
    )?.[0] as string;
    expect(failureUpdate).toContain("current_period_end <= NOW() THEN 'FREE' ELSE plan END");
    expect(failureUpdate).toContain('stripe_sync_at = $2');
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('handles subscription deletion while retaining an unexpired paid period', async () => {
    verifyStripeEvent.mockReturnValue({
      id: 'evt_fake_deleted',
      created: 1900000000,
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_fake_deleted',
          customer: 'cus_fake_001',
          status: 'canceled',
          current_period_end: 1900864000,
          metadata: { internal_user_id: user.sub },
          items: { data: [{ price: { id: 'price_test_monthly' } }] },
        },
      },
    });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('RETURNING event_id')) return { rows: [{ event_id: 'evt_fake_deleted' }] };
      if (sql.startsWith('SELECT status')) return { rows: [{ status: 'active' }] };
      if (sql.startsWith('SELECT user_id')) return { rows: [] };
      if (sql.startsWith('SELECT id FROM users')) return { rows: [{ id: user.sub }] };
      return { rows: [] };
    });
    const res = response();
    await stripeWebhookHandler(
      { body: Buffer.from('{}'), headers: { 'stripe-signature': 'sig_fake' } } as never,
      res,
    );
    const deletedUpdate = clientQuery.mock.calls.find(([sql]) =>
      String(sql).includes('INSERT INTO subscriptions'),
    )?.[0] as string;
    expect(deletedUpdate).toContain('stripe_sync_at = COALESCE($11, NOW())');
    expect(clientQuery.mock.calls.some(([sql]) => String(sql).startsWith('SELECT id FROM users'))).toBe(true);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('uses the current Stripe subscription snapshot, so older event payloads cannot reactivate cancellation', async () => {
    verifyStripeEvent.mockReturnValue({
      id: 'evt_fake_old_update',
      created: 1700000000,
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_fake_deleted',
          customer: 'cus_fake_001',
          status: 'active',
          current_period_end: 1900864000,
          items: { data: [{ price: { id: 'price_test_monthly' } }] },
        },
      },
    });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('RETURNING event_id'))
        return { rows: [{ event_id: 'evt_fake_old_update' }] };
      if (sql.startsWith('SELECT status'))
        return { rows: [{ status: 'canceled', stripe_sync_at: new Date('2030-03-01') }] };
      return { rows: [] };
    });
    const res = response();
    await stripeWebhookHandler(
      { body: Buffer.from('{}'), headers: { 'stripe-signature': 'sig_fake' } } as never,
      res,
    );
    expect(clientQuery.mock.calls.some(([sql]) => String(sql).startsWith('SELECT status'))).toBe(
      true,
    );
    expect(
      clientQuery.mock.calls.some(([sql]) => String(sql).includes("status = 'canceled'")),
    ).toBe(false);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { createCheckoutUrl, createPortalUrl, expireCheckoutSession } from './stripe.js';

const sessionsCreate = vi.fn();
const sessionsExpire = vi.fn();
const portalCreate = vi.fn();
vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(() => ({
    checkout: {
      sessions: {
        create: (...args: unknown[]) => sessionsCreate(...args),
        expire: (...args: unknown[]) => sessionsExpire(...args),
      },
    },
    billingPortal: { sessions: { create: (...args: unknown[]) => portalCreate(...args) } },
  })),
}));

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_PRO_MONTHLY_PRICE_ID;
  delete process.env.STRIPE_PRO_ANNUAL_PRICE_ID;
  vi.clearAllMocks();
});

describe('Stripe hosted billing', () => {
  it.each([
    ['monthly', 'price_test_monthly'],
    ['annual', 'price_test_annual'],
  ] as const)(
    'creates %s subscription Checkout with ten trial days and no payment-method override',
    async (plan, fakePrice) => {
      process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
      process.env.STRIPE_PRO_MONTHLY_PRICE_ID = 'price_test_monthly';
      process.env.STRIPE_PRO_ANNUAL_PRICE_ID = 'price_test_annual';
      sessionsCreate.mockResolvedValue({
        id: 'cs_test_fake',
        url: 'https://checkout.stripe.test/session',
      });
      await expect(
        createCheckoutUrl({
          userId: '00000000-0000-4000-8000-000000000001',
          email: 'fake@example.test',
          plan,
        }),
      ).resolves.toEqual({
        url: 'https://checkout.stripe.test/session',
        sessionId: 'cs_test_fake',
      });
      expect(Stripe).toHaveBeenCalledWith('sk_test_fake');
      const options = sessionsCreate.mock.calls[0][0];
      expect(options).toMatchObject({
        mode: 'subscription',
        line_items: [{ price: fakePrice, quantity: 1 }],
        subscription_data: { trial_period_days: 10 },
      });
      expect(options).not.toHaveProperty('payment_method_types');
    },
  );

  it('rejects a price id that is not allowed by the environment', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
    process.env.STRIPE_PRO_MONTHLY_PRICE_ID = 'prod_arbitrary';
    await expect(
      createCheckoutUrl({
        userId: '00000000-0000-4000-8000-000000000001',
        email: 'fake@example.test',
        plan: 'monthly',
      }),
    ).rejects.toThrow('Plano indisponível');
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it('creates portal session only for the supplied Stripe customer', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
    portalCreate.mockResolvedValue({ url: 'https://billing.stripe.test/portal' });
    await expect(createPortalUrl({ customerId: 'cus_test_fake' })).resolves.toBe(
      'https://billing.stripe.test/portal',
    );
    expect(portalCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: 'cus_test_fake' }),
    );
  });

  it('expires a previous Checkout Session before another can be offered', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
    sessionsExpire.mockResolvedValue({ id: 'cs_test_previous', status: 'expired' });
    await expect(expireCheckoutSession('cs_test_previous')).resolves.toBeUndefined();
    expect(sessionsExpire).toHaveBeenCalledWith('cs_test_previous');
  });
});

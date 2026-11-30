import { describe, expect, it } from 'vitest';
import { getBillingProvider } from './paymentProvider.js';

describe('payment provider extension', () => {
  it('keeps Stripe as the active provider and InfinitePay as an unimplemented extension', () => {
    expect(getBillingProvider('stripe')).toBeDefined();
    expect(() => getBillingProvider('infinitepay')).toThrow('ainda não implementado');
  });
});

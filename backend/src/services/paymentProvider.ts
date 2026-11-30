/** Contrato único para provedores atuais e futuros. InfinitePay permanece como extensão futura. */
export type BillingPlan = 'monthly' | 'annual';
export interface BillingProvider {
  createCheckout(input: {
    userId: string;
    email: string;
    plan: BillingPlan;
  }): Promise<{ url: string; sessionId: string }>;
  createPortal(input: { customerId: string }): Promise<string>;
}
export type BillingProviderName = 'stripe' | 'infinitepay';

export function getBillingProvider(name: BillingProviderName = 'stripe'): BillingProvider {
  if (name === 'stripe')
    return {
      async createCheckout(input) {
        return (await import('./stripe.js')).createCheckoutUrl(input);
      },
      async createPortal(input) {
        return (await import('./stripe.js')).createPortalUrl(input);
      },
    };
  throw new Error('Provedor de cobrança ainda não implementado');
}

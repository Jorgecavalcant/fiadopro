const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';

export type PublicPrices = { free: number; monthly: number; annual: number; annualSavingsPercent: number };
export type PriceState = { status: 'loading' } | { status: 'available'; prices: PublicPrices } | { status: 'unavailable' };

/** The backend publishes only its sellable catalogue. Failure must never invent prices. */
export async function fetchPublicPrices(): Promise<PriceState> {
  try {
    const response = await fetch(`${API_URL}/billing/prices`, { credentials: 'omit' });
    const data = await response.json();
    const p = data?.prices;
    if (!response.ok || !data?.success || !p ||
      ![p.free, p.monthly, p.annual, p.annualSavingsPercent].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) {
      return { status: 'unavailable' };
    }
    return { status: 'available', prices: p };
  } catch {
    return { status: 'unavailable' };
  }
}

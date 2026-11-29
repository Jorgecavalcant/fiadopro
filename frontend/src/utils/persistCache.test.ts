import { describe, expect, it, vi } from 'vitest';
import { persistCache, type CacheState } from './persistCache';

const state: CacheState = {
  customers: [],
  transactions: [
    { id: 'transaction-1', customerId: 'customer-1', type: 'PAYMENT', amount: 10, description: 'Pagamento', timestamp: 1795900000000, status: 'CONFIRMED', attachment: { data: 'base64-image', mimeType: 'image/png', name: 'receipt.png' } },
  ],
  events: [],
  language: 'pt',
  isPro: false,
  user: null,
  debts: [],
  auditLog: [],
  plan: null,
  ownerExpenses: [],
  credentials: null,
};

describe('persistCache', () => {
  it('persists the complete cache when storage succeeds', () => {
    const setItem = vi.fn();
    persistCache('cache-key', state, setItem);
    expect(setItem).toHaveBeenCalledOnce();
    expect(JSON.parse(setItem.mock.calls[0][1])).toEqual(state);
  });

  it('retries without attachment data when the first write fails', () => {
    const setItem = vi.fn().mockImplementationOnce(() => { throw new Error('quota'); });
    persistCache('cache-key', state, setItem);
    expect(setItem).toHaveBeenCalledTimes(2);
    const saved = JSON.parse(setItem.mock.calls[1][1]);
    expect(saved.transactions[0].attachment).toEqual({ mimeType: 'image/png', name: 'receipt.png' });
  });

  it('warns and does not throw when both writes fail', () => {
    const setItem = vi.fn(() => { throw new Error('quota'); });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => persistCache('cache-key', state, setItem)).not.toThrow();
    expect(setItem).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

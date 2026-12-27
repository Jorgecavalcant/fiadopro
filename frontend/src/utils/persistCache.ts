import type { Transaction } from '../types';

export interface CacheState {
  customers: unknown[];
  transactions: Transaction[];
  events: unknown[];
  language: unknown;
  isPro: unknown;
  user: unknown;
  debts: unknown;
  auditLog: unknown;
  plan: unknown;
  ownerExpenses: unknown;
  credentials: unknown;
}

type SetItem = (key: string, value: string) => void;

export function persistCache(key: string, state: CacheState, setItem: SetItem): void {
  try {
    setItem(key, JSON.stringify(state));
  } catch (error) {
    const transactions = state.transactions.map((transaction) => {
      if (!transaction.attachment) return transaction;
      const { data: _data, ...attachment } = transaction.attachment;
      return { ...transaction, attachment };
    });

    try {
      setItem(key, JSON.stringify({ ...state, transactions }));
    } catch (fallbackError) {
      console.warn('Não foi possível salvar o cache local do Fiado Pro.', fallbackError ?? error);
    }
  }
}

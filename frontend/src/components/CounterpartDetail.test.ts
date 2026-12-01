import { describe, expect, it } from 'vitest';
import { openCounterpartDebts, visibleCounterpartTransactions } from './CounterpartDetail';
import type { CounterpartTransaction } from '../services/syncService';

const transaction = (status: CounterpartTransaction['status'], id: string): CounterpartTransaction => ({
  id,
  type: 'DEBT',
  status,
  amount: 10,
  description: id,
  occurred_at: '2026-12-01T12:00:00Z',
  due_date: null,
  attachment: null,
  payment_method: null,
  created_by_user_id: 'user-1',
  applies_to_transaction_id: null,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
});

describe('visibleCounterpartTransactions', () => {
  it('keeps only confirmed and pending transactions', () => {
    const transactions = [
      transaction('CONFIRMED', 'confirmed'),
      transaction('PENDING', 'pending'),
      transaction('REJECTED', 'rejected'),
      transaction('CANCELLED', 'cancelled'),
    ];

    expect(visibleCounterpartTransactions(transactions).map(({ id }) => id)).toEqual([
      'confirmed',
      'pending',
    ]);
  });
});

describe('openCounterpartDebts', () => {
  it('excludes cancelled, rejected, deleted and non-debt transactions', () => {
    const transactions = [
      transaction('CONFIRMED', 'confirmed'),
      transaction('PENDING', 'pending'),
      transaction('REJECTED', 'rejected'),
      transaction('CANCELLED', 'cancelled'),
      { ...transaction('CONFIRMED', 'deleted'), deleted_at: '2026-12-01T12:00:00Z' },
      { ...transaction('CONFIRMED', 'payment'), type: 'PAYMENT' as const },
    ];

    expect(openCounterpartDebts(transactions).map(({ id }) => id)).toEqual(['confirmed', 'pending']);
  });
});

import { describe, expect, it } from 'vitest';
import type { OwnerExpense } from '../types';
import { filterOwnerExpenses } from './ownerExpenses';

const expenses: OwnerExpense[] = [
  { id: 'old', eventId: 'e', eventName: 'Antiga', amount: 10, description: 'Antiga', date: new Date(2026, 0, 31, 23, 59).getTime(), isPaid: true },
  { id: 'current', eventId: 'e', eventName: 'Atual', amount: 20, description: 'Atual', date: new Date(2026, 1, 1, 12).getTime(), isPaid: false },
  { id: 'last', eventId: 'e', eventName: 'Anterior', amount: 30, description: 'Anterior', date: new Date(2026, 1, 28, 23, 59).getTime(), isPaid: false },
  { id: 'future', eventId: 'e', eventName: 'Futura', amount: 40, description: 'Futura', date: new Date(2026, 2, 1).getTime(), isPaid: false },
];

describe('filtro de período das despesas', () => {
  const now = new Date(2026, 1, 15, 12);
  it('filtra este mês e o anterior', () => {
    expect(filterOwnerExpenses(expenses, 'month', now).map((item) => item.id)).toEqual(['current', 'last']);
    expect(filterOwnerExpenses(expenses, 'previous', now).map((item) => item.id)).toEqual(['old']);
  });
  it('inclui os limites do período personalizado', () => {
    expect(filterOwnerExpenses(expenses, 'custom', now, '2026-02-01', '2026-02-28').map((item) => item.id)).toEqual(['current', 'last']);
  });
});

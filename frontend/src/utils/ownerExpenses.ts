import type { OwnerExpense } from '../types';

export type ExpensePeriod = 'month' | 'previous' | 'custom';

export function filterOwnerExpenses(
  expenses: OwnerExpense[],
  period: ExpensePeriod,
  now = new Date(),
  customStart = '',
  customEnd = '',
): OwnerExpense[] {
  return expenses.filter((expense) => {
    const date = new Date(expense.date);
    if (period === 'custom') {
      const from = customStart ? new Date(`${customStart}T00:00:00`) : null;
      const to = customEnd ? new Date(`${customEnd}T23:59:59.999`) : null;
      return (!from || date >= from) && (!to || date <= to);
    }
    const month = new Date(now.getFullYear(), now.getMonth() - (period === 'previous' ? 1 : 0), 1);
    return date >= month && date < new Date(month.getFullYear(), month.getMonth() + 1, 1);
  });
}

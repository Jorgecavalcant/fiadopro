import { describe, expect, it } from 'vitest';
import { summarizeOverdue } from './overdue';

const now = Date.parse('2026-10-29T15:00:00-03:00');

describe('summarizeOverdue', () => {
  it('conta só a dívida vencida e deixa de fora a que não tem vencimento', () => {
    const overdueDue = Date.parse('2026-10-28T00:00:00Z');
    const result = summarizeOverdue(
      [
        {
          customerId: 'c1',
          type: 'DEBT',
          status: 'CONFIRMED',
          amount: 80,
          dueDate: overdueDue,
        },
        {
          customerId: 'c1',
          type: 'DEBT',
          status: 'CONFIRMED',
          amount: 40,
        },
      ],
      [{ id: 'c1', rawBalance: 120 }],
      now,
    );

    expect(result.count).toBe(1);
    expect(result.amount).toBe(80);
    expect(result.customerIds).toEqual(['c1']);
  });

  it('soma e lista apenas débitos vencidos confirmados ou pendentes não excluídos', () => {
    const dueDate = Date.parse('2026-10-28T00:00:00Z');
    const transactions = [
      { id: 'confirmed', customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 40, dueDate },
      { id: 'pending', customerId: 'c1', type: 'DEBT', status: 'PENDING', amount: 30, dueDate },
      { id: 'paid', customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 10, dueDate, deletedAt: 1 },
      { id: 'rejected', customerId: 'c1', type: 'DEBT', status: 'REJECTED', amount: 20, dueDate },
      { id: 'cancelled', customerId: 'c1', type: 'DEBT', status: 'CANCELLED', amount: 25, dueDate },
      { id: 'payment', customerId: 'c1', type: 'PAYMENT', status: 'CONFIRMED', amount: 15, dueDate },
    ];
    const result = summarizeOverdue(transactions, [{ id: 'c1', rawBalance: 70 }], now);
    expect(result.amount).toBe(70);
    expect(result.customers).toEqual([{
      customerId: 'c1', amount: 70, count: 2,
      transactions: [{ id: 'confirmed', amount: 40 }, { id: 'pending', amount: 30 }],
    }]);
    expect(result.customers.reduce((sum, customer) => sum + customer.amount, 0)).toBe(result.amount);
  });

  it('distribui saldo remanescente pelas dívidas vencidas mais antigas sem inflar a soma das linhas', () => {
    const result = summarizeOverdue(
      [
        { id: 'old', customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 80, dueDate: Date.parse('2026-10-25T00:00:00Z') },
        { id: 'new', customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 80, dueDate: Date.parse('2026-10-28T00:00:00Z') },
      ],
      [{ id: 'c1', rawBalance: 100 }],
      now,
    );
    expect(result.amount).toBe(100);
    expect(result.customers[0].transactions).toEqual([{ id: 'old', amount: 80 }, { id: 'new', amount: 20 }]);
    expect(result.customers[0].transactions.reduce((sum, transaction) => sum + transaction.amount, 0)).toBe(result.amount);
  });

  it('não conta quando o saldo não é positivo nem quando o vencimento é hoje', () => {
    const yesterday = Date.parse('2026-10-28T00:00:00Z');
    const today = Date.parse('2026-10-29T00:00:00Z');
    const debt = {
      customerId: 'c1',
      type: 'DEBT' as const,
      status: 'CONFIRMED' as const,
      amount: 80,
      dueDate: yesterday,
    };

    expect(summarizeOverdue([debt], [{ id: 'c1', rawBalance: 0 }], now).count).toBe(0);
    expect(summarizeOverdue([debt], [{ id: 'c1', rawBalance: -10 }], now).amount).toBe(0);
    expect(
      summarizeOverdue([{ ...debt, dueDate: today }], [{ id: 'c1', rawBalance: 80 }], now).count,
    ).toBe(0);
  });

  it('limita o atraso ao saldo aberto após pagamento parcial', () => {
    const dueDate = Date.parse('2026-10-28T00:00:00Z');
    const result = summarizeOverdue(
      [{ customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 320, dueDate }],
      [{ id: 'c1', rawBalance: 220 }],
      now,
    );
    expect(result.amount).toBe(220);
  });
});

it('retira apenas a dívida vinculada quitada e mantém a outra em atraso', () => {
  const dueDate = Date.parse('2026-10-28T00:00:00Z');
  const rows = [
    { id: 'a', customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 80, dueDate },
    { id: 'b', customerId: 'c1', type: 'DEBT', status: 'CONFIRMED', amount: 80, dueDate },
    { id: 'p', customerId: 'c1', type: 'PAYMENT', status: 'CONFIRMED', amount: 80, allocations: [{ debtId: 'a', amount: 80 }] },
  ];
  const result = summarizeOverdue(rows, [{ id: 'c1', rawBalance: 80 }], now);
  expect(result.customers[0].transactions).toEqual([{ id: 'b', amount: 80 }]);
  expect(result.count).toBe(1);
  expect(result.customerIds).toEqual(['c1']);
});

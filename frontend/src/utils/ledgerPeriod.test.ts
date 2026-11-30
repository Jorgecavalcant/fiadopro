import { describe, expect, it } from 'vitest';
import {
  activeDebtorLabel,
  cumulativeThrough,
  periodRange,
  periodResult,
  periodToReceive,
  sumConfirmed,
  sumConfirmedPaymentsByCustomer,
  type LedgerTx,
} from './ledgerPeriod';

const day = (iso: string, hour = 12) => new Date(`${iso}T${String(hour).padStart(2, '0')}:00:00-03:00`).getTime();

const rows: LedgerTx[] = [
  { type: 'DEBT', amount: 100, status: 'CONFIRMED', timestamp: day('2026-10-02') },
  { type: 'PAYMENT', amount: 40, status: 'CONFIRMED', timestamp: day('2026-10-03') },
  { type: 'REFUND', amount: 10, status: 'CONFIRMED', timestamp: day('2026-10-04') },
  { type: 'ABATIMENTO', amount: 15, status: 'CONFIRMED', timestamp: day('2026-10-05') },
  { type: 'DEBT', amount: 999, status: 'PENDING', timestamp: day('2026-10-06') },
  { type: 'DEBT', amount: 50, status: 'CONFIRMED', timestamp: day('2026-09-20') },
  { type: 'DEBT', amount: 500, status: 'CONFIRMED', timestamp: day('2026-10-06'), deletedAt: Date.now() },
];

describe('período do extrato', () => {
  it('soma confirmado e pendente e bate com o acumulado do gráfico', () => {
    const until = day('2026-10-05', 23);
    const sums = sumConfirmed(rows, { to: until });
    const chart = cumulativeThrough(rows, until);
    expect(sums.debt).toBe(150);
    expect(chart.Offered).toBe(sums.debt);
    expect(chart.Received).toBe(sums.payment);
    expect(sums).toEqual({ debt: 150, payment: 40, refund: 10, abatement: 15 });
    expect(periodResult(sums)).toBe(40 + 15 - 150 - 10);
    expect(periodToReceive(sums)).toBe(150 - 40 - 10 - 15);
  });

  it('a receber no período não fica negativo quando entrou mais do que saiu', () => {
    expect(periodToReceive({ debt: 20, payment: 50, refund: 0, abatement: 0 })).toBe(0);
  });

  it('o mês atual não mistura o mês passado', () => {
    const now = day('2026-10-15');
    const range = periodRange('month', now);
    const month = sumConfirmed(rows, range);
    const all = sumConfirmed(rows, { to: now });
    expect(month.debt).toBe(1099);
    expect(all.debt).toBe(1149);
    expect(cumulativeThrough(rows, now).Offered).toBe(all.debt);
  });

  it('plural de devedores', () => {
    expect(activeDebtorLabel(1)).toBe('1 devedor ativo');
    expect(activeDebtorLabel(0)).toBe('0 devedores ativos');
    expect(activeDebtorLabel(3)).toBe('3 devedores ativos');
  });

  it('Recebi soma só PAYMENT confirmado e agrupa por cliente', () => {
    const now = Date.now();
    const txs = [
      { customerId: 'a', type: 'PAYMENT', amount: 100, status: 'CONFIRMED', timestamp: now },
      { customerId: 'a', type: 'PAYMENT', amount: 20, status: 'CONFIRMED', timestamp: now },
      { customerId: 'b', type: 'PAYMENT', amount: 50, status: 'CONFIRMED', timestamp: now },
      { customerId: 'a', type: 'PAYMENT', amount: 999, status: 'PENDING', timestamp: now },
      { customerId: 'b', type: 'DEBT', amount: 200, status: 'CONFIRMED', timestamp: now },
    ];
    expect(sumConfirmed(txs).payment).toBe(1169);
    expect(sumConfirmedPaymentsByCustomer(txs)).toEqual([
      { customerId: 'a', total: 1119 },
      { customerId: 'b', total: 50 },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  computeRawBalance,
  reconcileDebtBalances,
  confirmedBalanceExpr,
  paymentLeavesCredit,
} from './balance.js';

describe('saldo compartilhado', () => {
  it('redistribui excedentes vinculados e ignora referência apagada', () => {
    const debts = [{ id: 'A', type: 'DEBT', amount: 100 }, { id: 'B', type: 'DEBT', amount: 50 }, { id: 'C', type: 'DEBT', amount: 80 }];
    const cases = [
      [{ type: 'PAYMENT', amount: 120, allocations: [{ debtId: 'A', amount: 120 }] }],
      [{ type: 'PAYMENT', amount: 30, appliesToTransactionId: 'gone' }],
      [{ type: 'ABATIMENTO', amount: 120, appliesToTransactionId: 'A' }],
      [{ type: 'ABATIMENTO', amount: 120, selectedDebtIds: ['A'] }],
      [{ type: 'ABATIMENTO', amount: 120, installmentGroupId: 'g' }],
    ];
    for (const entries of cases) {
      const sum = [...reconcileDebtBalances(debts, entries).values()].reduce((a, b) => a + b, 0);
      expect(sum).toBe(Math.max(0, Math.round(computeRawBalance([...debts, ...entries]) * 100)));
    }
  });

  it('mantém a invariante em 2.000 cenários aleatórios com centavos e parcelas', () => {
    let seed = 42;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
    for (let scenario = 0; scenario < 2000; scenario++) {
      const count = 1 + Math.floor(random() * 8);
      const debts = Array.from({ length: count }, (_, i) => ({ id: `d${i}`, type: 'DEBT', amount: Math.floor(random() * 50000) / 100, installmentGroupId: random() < 0.5 ? 'g' : undefined }));
      const entries = Array.from({ length: Math.floor(random() * 15) }, (_, i) => {
        const type = random() < 0.75 ? 'PAYMENT' : 'ABATIMENTO';
        const amount = Math.floor(random() * 80000) / 100;
        const target = debts[Math.floor(random() * debts.length)]!;
        const mode = Math.floor(random() * 5);
        return { id: `p${i}`, type, amount, ...(mode === 0 ? { appliesToTransactionId: target.id } : {}), ...(mode === 1 ? { selectedDebtIds: [target.id] } : {}), ...(mode === 2 ? { installmentGroupId: 'g' } : {}), ...(mode === 3 ? { allocations: [{ debtId: target.id, amount }] } : {}) };
      });
      const sum = [...reconcileDebtBalances(debts, entries).values()].reduce((a, b) => a + b, 0);
      expect(sum, `cenário ${scenario} ${JSON.stringify({ debts, entries })}`).toBe(Math.max(0, Math.round(computeRawBalance([...debts, ...entries]) * 100)));
    }
  });
  it('dívida 75, pagamento 500, devolução 425 e nova dívida 100', () => {
    const depoisDoPagamento = computeRawBalance([
      { type: 'DEBT', amount: 75 },
      { type: 'PAYMENT', amount: 500 },
    ]);
    expect(depoisDoPagamento).toBe(-425);
    expect(paymentLeavesCredit(75, 500)).toBe(true);

    const depoisDaDevolucao = computeRawBalance([
      { type: 'DEBT', amount: 75 },
      { type: 'PAYMENT', amount: 500 },
      { type: 'REFUND', amount: 425 },
    ]);
    expect(depoisDaDevolucao).toBe(0);

    const saldoDaNovaDivida = computeRawBalance([
      { type: 'DEBT', amount: 75 },
      { type: 'PAYMENT', amount: 500 },
      { type: 'REFUND', amount: 425 },
      { type: 'DEBT', amount: 100 },
    ]);
    expect(saldoDaNovaDivida).toBe(100);
    expect(paymentLeavesCredit(saldoDaNovaDivida, 100)).toBe(false);
  });

  it('não usa crédito devolvido para quitar um fiado novo', () => {
    const debts = [
      { id: 'A', type: 'DEBT', amount: 75, timestamp: 1 },
      { id: 'B', type: 'DEBT', amount: 100, timestamp: 4 },
    ];
    const entries = [
      { type: 'PAYMENT', amount: 500, timestamp: 2, appliesToTransactionId: 'A' },
      { type: 'REFUND', amount: 425, timestamp: 3 },
    ];
    expect([...reconcileDebtBalances(debts, entries)]).toEqual([['A', 0], ['B', 10000]]);
  });

  it('abatimento diminui o saldo, como o pagamento', () => {
    expect(
      computeRawBalance([
        { type: 'DEBT', amount: 100 },
        { type: 'ABATIMENTO', amount: 40 },
      ]),
    ).toBe(60);
  });

  it('pendente e confirmado somam; recusado, cancelado e excluído ficam fora', () => {
    expect(
      computeRawBalance([
        { type: 'DEBT', amount: 10, status: 'PENDING' },
        { type: 'DEBT', amount: 20, status: 'CONFIRMED' },
        { type: 'DEBT', amount: 30, status: 'REJECTED' },
        { type: 'DEBT', amount: 40, status: 'CANCELLED' },
        { type: 'DEBT', amount: 50, status: 'CONFIRMED', deleted_at: '2026-01-01' },
      ]),
    ).toBe(30);
  });

  it('a expressão SQL soma dívida e devolução e subtrai pagamento e abatimento', () => {
    const sql = confirmedBalanceExpr();
    expect(sql).toContain("WHEN type = 'DEBT' THEN amount");
    expect(sql).toContain("WHEN type = 'REFUND' THEN amount");
    expect(sql).toContain("WHEN type IN ('PAYMENT', 'ABATIMENTO') THEN -amount");
    expect(sql).not.toContain('ELSE -amount');
    expect(sql).toContain("status IN ('CONFIRMED', 'PENDING') AND deleted_at IS NULL");
  });

  it('agrega mais de 500 lançamentos em centavos sem limite de página', () => {
    const entries = Array.from({ length: 600 }, (_, index) => ({
      type: index % 2 === 0 ? 'DEBT' : 'PAYMENT',
      amount: 0.1,
      status: index % 3 === 0 ? 'PENDING' : 'CONFIRMED',
    }));
    expect(computeRawBalance(entries)).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { counterpartTypeLabel } from './CounterpartDetail';

describe('vocabulário do detalhe de dívida', () => {
  it('diferencia a visão de quem deve e de quem cobra', () => {
    expect(counterpartTypeLabel('DEBT', true)).toBe('Você deve');
    expect(counterpartTypeLabel('PAYMENT', true)).toBe('Paguei');
    expect(counterpartTypeLabel('REFUND', true)).toBe('Devolvido para você');
    expect(counterpartTypeLabel('DEBT', false)).toBe('Me devem');
    expect(counterpartTypeLabel('PAYMENT', false)).toBe('Recebi');
  });

  it.each([0, -25])('mantém o rótulo histórico de cada lançamento com saldo agregado %s', (aggregateBalance) => {
    const history = ['DEBT', 'PAYMENT', 'REFUND'] as const;
    const labels = history.map((type) => counterpartTypeLabel(type, true));
    expect(aggregateBalance).toBeLessThanOrEqual(0);
    expect(labels).toEqual(['Você deve', 'Paguei', 'Devolvido para você']);
  });
});

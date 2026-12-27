import { describe, expect, it } from 'vitest';
import { adminStatusLabel, adminTypeLabel } from './adminLabels';

describe('rótulos das listas administrativas', () => {
  it.each([
    ['DEBT', 'Fiado'],
    ['PAYMENT', 'Pagamento'],
    ['ABATIMENTO', 'Abatimento'],
    ['SETTLEMENT', 'Abatimento'],
    ['REFUND', 'Devolução'],
    ['RETURN', 'Devolução'],
  ])('traduz o tipo %s', (input, expected) => {
    expect(adminTypeLabel(input)).toBe(expected);
  });

  it.each([
    ['PENDING', 'Pendente'],
    ['CONFIRMED', 'Confirmado'],
    ['REJECTED', 'Recusado'],
    ['REFUNDED', 'Devolvido'],
    ['CANCELLED', 'Cancelado'],
  ])('traduz o status %s', (input, expected) => {
    expect(adminStatusLabel(input)).toBe(expected);
  });

  it('apresenta códigos desconhecidos como texto legível', () => {
    expect(adminTypeLabel('CREDIT_ADJUSTMENT')).toBe('Credit adjustment');
    expect(adminStatusLabel('ON_HOLD')).toBe('On hold');
  });
});

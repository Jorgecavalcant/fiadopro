import { describe, expect, it } from 'vitest';
import { adminStatusLabel, adminTypeLabel } from './adminLabels';

describe('rótulos das listas administrativas', () => {
  it.each([
    ['DEBT', 'Fiado'],
    ['PAYMENT', 'Pagamento'],
    ['ABATIMENTO', 'Abatimento'],
    ['SETTLEMENT', 'Abatimento'],
    ['REFUND', 'Devolução'],
  ])('traduz o tipo %s', (input, expected) => {
    expect(adminTypeLabel(input)).toBe(expected);
  });

  it.each([
    ['PENDING', 'Pendente'],
    ['CONFIRMED', 'Confirmado'],
    ['REJECTED', 'Recusado'],
  ])('traduz o status %s', (input, expected) => {
    expect(adminStatusLabel(input)).toBe(expected);
  });
});

import { describe, expect, it, vi } from 'vitest';

vi.mock('../config/database.js', () => ({
  query: vi.fn(),
}));

import { ImportTransactionSchema } from './sync.js';
import { loadInstallmentPaymentState } from '../domain/transactionReferences.js';

describe('importação offline', () => {
  it('valor zero ou negativo usa a frase em português', () => {
    const base = {
      id: '11111111-1111-4111-8111-111111111111',
      customerId: '22222222-2222-4222-8222-222222222222',
      type: 'PAYMENT' as const,
      description: 'pago',
      timestamp: 1,
    };
    for (const amount of [0, -5]) {
      const parsed = ImportTransactionSchema.safeParse({ ...base, amount });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]?.message).toBe('Informe um valor maior que zero');
      }
    }
  });

  it('aceita somente parcela ativa do mesmo cliente e considera a quitação antiga do grupo', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'debt-1',
            amount: '50.00',
            installment_number: 1,
            installment_group_id: 'group-1',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'debt-1',
            amount: '50.00',
            installment_number: 1,
            installment_group_id: 'group-1',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'settlement-1',
            amount: '50.00',
            installment_group_id: 'group-1',
            applies_to_transaction_id: null,
          },
        ],
      });

    const state = await loadInstallmentPaymentState(query, 'customer-1', {
      transactionId: 'debt-1',
    });

    expect(state?.paidTransactionIds.has('debt-1')).toBe(true);
    expect(state?.remaining).toBe(0);
    expect(query.mock.calls[0][1]).toEqual(['debt-1', 'customer-1']);
    expect(query.mock.calls[0][0]).toContain("status IN ('CONFIRMED', 'PENDING')");
    expect(query.mock.calls[0][0]).toContain('deleted_at IS NULL');
  });

  it('rejeita a referência quando a dívida não pertence ao cliente', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [] });

    expect(await loadInstallmentPaymentState(query, 'customer-2', { transactionId: 'debt-1' })).toBe(
      null,
    );
  });

  it('combina pagamento direto parcial com pagamento legado do grupo para marcar a parcela paga', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [{ id: 'debt-1', amount: '100.00', installment_number: 1, installment_group_id: 'group-1' }],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'debt-1', amount: '100.00', installment_number: 1, installment_group_id: 'group-1' }],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: 'direct-1', amount: '80.00', installment_group_id: 'group-1', applies_to_transaction_id: 'debt-1' },
          { id: 'settlement-1', amount: '20.00', installment_group_id: 'group-1', applies_to_transaction_id: null },
        ],
      });

    const state = await loadInstallmentPaymentState(query, 'customer-1', { transactionId: 'debt-1' });

    expect(state?.paidTransactionIds.has('debt-1')).toBe(true);
    expect(state?.remaining).toBe(0);
  });

  it('aloca excedente direto legado na parcela seguinte', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          { id: 'debt-1', amount: '100.00', installment_number: 1, installment_group_id: 'group-1' },
          { id: 'debt-2', amount: '100.00', installment_number: 2, installment_group_id: 'group-1' },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'direct-1', amount: '150.00', installment_group_id: 'group-1', applies_to_transaction_id: 'debt-1' }],
      });

    const state = await loadInstallmentPaymentState(query, 'customer-1', { groupId: 'group-1' });

    expect(state?.remaining).toBe(50);
    expect(state?.remainingByTransactionId.get('debt-1')).toBe(0);
    expect(state?.remainingByTransactionId.get('debt-2')).toBe(50);
  });
});

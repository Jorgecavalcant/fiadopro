import { describe, expect, it } from 'vitest';
import { buildPixPayload, buildPixWhatsAppMessage, createManualPixPayment, pixCrc16 } from './pix';

const settings = { type: 'RANDOM' as const, key: '123e4567-e12b-12d1-a456-426655440000', receiverName: 'FULANO DE TAL', receiverCity: 'BRASILIA' };
describe('Pix BR Code', () => {
  it('confere CRC do exemplo publicado pelo Banco Central', () => {
    const payload = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
    expect(pixCrc16(payload)).toBe('1D3D');
    expect(pixCrc16('123456789')).toBe('29B1');
  });
  it('gera campos, valor e identificador, com CRC consistente', () => {
    const payload = buildPixPayload({ settings, amountCents: 12345, txid: 'ABC123' });
    expect(payload).toBe('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865406123.455802BR5913FULANO DE TAL6008BRASILIA62100506ABC12363048564');
    expect(payload).toContain('5406123.45');
    expect(payload).toContain('5913FULANO DE TAL6008BRASILIA62100506ABC1236304');
    expect(payload.slice(-4)).toBe(pixCrc16(payload.slice(0, -4)));
    expect(buildPixWhatsAppMessage('Ana', payload)).toContain(payload);
  });
  it('rejeita valores e txid inválidos', () => {
    expect(() => buildPixPayload({ settings, amountCents: 0, txid: 'A' })).toThrow();
    expect(() => buildPixPayload({ settings, amountCents: 10, txid: 'a-b' })).toThrow();
  });
  it('prepara lançamento para o fluxo existente, sem afirmar liquidação bancária', () => {
    expect(createManualPixPayment({ id: '1', customerId: '2', amountCents: 1234, timestamp: 1, linked: true })).toMatchObject({ amount: 12.34, type: 'PAYMENT', paymentMethod: 'PIX', status: 'PENDING' });
  });
});

it('gera txid estável e único a partir do UUID', async () => {
  const { pixTxidFromChargeId } = await import('./pix');
  const first = pixTxidFromChargeId('bbbbbbbb-0000-4000-8000-000000000010');
  expect(first).toMatch(/^[A-Z0-9]{25}$/);
  expect(pixTxidFromChargeId('bbbbbbbb-0000-4000-8000-000000000010')).toBe(first);
  expect(pixTxidFromChargeId('bbbbbbbb-0000-4000-8000-000000000011')).not.toBe(first);
  expect(() => pixTxidFromChargeId('invalido')).toThrow();
});
it('codifica o payload localmente em matriz quadrada', async () => {
  const { encodePixQr, pixQrQuietZonePercent } = await import('./pixQr');
  const matrix = encodePixQr(buildPixPayload({ settings, amountCents: 12345, txid: 'ABC123' }));
  expect(matrix.length).toBeGreaterThan(21);
  expect(matrix.every(row => row.length === matrix.length)).toBe(true);
  expect(matrix[0].slice(0, 7)).toEqual([true, true, true, true, true, true, true]);
  const qrWidth = 144;
  const padding = qrWidth * pixQrQuietZonePercent(matrix.length) / 100;
  expect(padding / ((qrWidth - 2 * padding) / matrix.length)).toBeCloseTo(4, 6);
  expect(() => pixQrQuietZonePercent(0)).toThrow();
  expect(() => encodePixQr('')).toThrow();
});

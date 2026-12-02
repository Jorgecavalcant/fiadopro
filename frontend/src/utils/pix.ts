import type { Transaction } from '../types';

export type PixKeyType = 'CPF' | 'CNPJ' | 'PHONE' | 'EMAIL' | 'RANDOM';
export interface PixSettings { type: PixKeyType; key: string; receiverName: string; receiverCity: string }
export interface PixCharge { settings: PixSettings; amountCents: number; txid: string }

function tlv(id: string, value: string): string {
  if (!/^[\x20-\x7e]*$/.test(value) || value.length > 99) throw new Error('Campo Pix inválido.');
  return id + String(value.length).padStart(2, '0') + value;
}
export function pixCrc16(value: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(value)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
/** Recebe apenas dados validados pelo servidor; valor inteiro em centavos. */
export function buildPixPayload({ settings, amountCents, txid }: PixCharge): string {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 9999999999999) throw new Error('Valor Pix inválido.');
  if (!/^(?:[A-Za-z0-9]{1,25}|\*\*\*)$/.test(txid)) throw new Error('Identificador Pix inválido.');
  if (!settings.key || settings.key.length > 77 || !/^[\x21-\x7e]+$/.test(settings.key)) throw new Error('Chave Pix inválida.');
  if (!/^[A-Z0-9 $%*+\-./:]{1,25}$/.test(settings.receiverName) || !/^[A-Z0-9 $%*+\-./:]{1,15}$/.test(settings.receiverCity)) throw new Error('Recebedor Pix inválido.');
  const amount = `${Math.floor(amountCents / 100)}.${String(amountCents % 100).padStart(2, '0')}`;
  const body = tlv('00', '01') + tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', settings.key)) + tlv('52', '0000') + tlv('53', '986') + tlv('54', amount) + tlv('58', 'BR') + tlv('59', settings.receiverName) + tlv('60', settings.receiverCity) + tlv('62', tlv('05', txid)) + '6304';
  return body + pixCrc16(body);
}
/** O mesmo texto serve para copia e cola e para codificação QR local. */
export function buildPixWhatsAppMessage(customerName: string, payload: string): string {
  return `Olá ${customerName}! Segue o Pix copia e cola para pagamento:\n\n${payload}\n\nObrigado!`;
}
/** Entregar ao mesmo fluxo de lançamentos já usado pelo aplicativo. Não comprova liquidação. */
export function createManualPixPayment(input: { id: string; customerId: string; amountCents: number; timestamp: number; linked: boolean; appliesToTransactionId?: string; creditConfirmed?: boolean }): Transaction {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0 || !input.id || !input.customerId || !Number.isFinite(input.timestamp)) throw new Error('Pagamento inválido.');
  return { id: input.id, customerId: input.customerId, amount: input.amountCents / 100, timestamp: input.timestamp, type: 'PAYMENT', description: 'Pagamento Pix', paymentMethod: 'PIX', status: input.linked ? 'PENDING' : 'CONFIRMED', appliesToTransactionId: input.appliesToTransactionId, creditConfirmed: input.creditConfirmed };
}

/** Identificador determinístico e reversível em base 36 para o UUID da cobrança. */
export function pixTxidFromChargeId(chargeId: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(chargeId)) throw new Error('Identificador da cobrança inválido.');
  return BigInt(`0x${chargeId.replace(/-/g, '')}`).toString(36).toUpperCase().padStart(25, '0');
}

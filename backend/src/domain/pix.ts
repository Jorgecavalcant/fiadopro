import { z } from 'zod';
import { validCnpj } from './registrationData.js';

export const PixType = z.enum(['CPF', 'CNPJ', 'PHONE', 'EMAIL', 'RANDOM']);
function documentValid(value: string, weights: number[]): boolean {
  if (/^(\d)\1+$/.test(value)) return false;
  for (let digit = 0; digit < 2; digit++) {
    const base = value.slice(0, value.length - 2 + digit);
    const w = weights.slice(weights.length - base.length);
    const remainder = [...base].reduce((sum, n, i) => sum + Number(n) * w[i], 0) % 11;
    if (Number(value[base.length]) !== (remainder < 2 ? 0 : 11 - remainder)) return false;
  }
  return true;
}
export function normalizePixKey(type: z.infer<typeof PixType>, input: string): string {
  const value = input.trim();
  if (type === 'CNPJ') {
    if (!validCnpj(value)) throw new Error('Chave Pix inválida.');
    return value.toUpperCase().replace(/[.\x2f-]/g, '');
  }
  if (type === 'CPF') {
    if (!/^[\d.\-/]+$/.test(value)) throw new Error('Chave Pix inválida.');
    const digits = value.replace(/\D/g, '');
    const length = 11;
    const weights = [11,10,9,8,7,6,5,4,3,2];
    if (digits.length !== length || !documentValid(digits, weights)) throw new Error('Chave Pix inválida.');
    return digits;
  }
  if (type === 'PHONE') {
    if (!/^[+\d ()-]+$/.test(value)) throw new Error('Chave Pix inválida.');
    let digits = value.replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
    const validDdds = new Set([11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99]);
    if (!/^55[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(digits) || !validDdds.has(Number(digits.slice(2, 4)))) throw new Error('Chave Pix inválida.');
    return `+${digits}`;
  }
  if (type === 'EMAIL') {
    const email = value.toLowerCase();
    if (email.length > 77 || !z.string().email().safeParse(email).success || !/^[\x21-\x7e]+$/.test(email)) throw new Error('Chave Pix inválida.');
    return email;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error('Chave Pix inválida.');
  return value.toLowerCase();
}
export function normalizeReceiver(value: string, max: number): string {
  const result = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!result || result.length > max || !/^[A-Z0-9 $%*+\-./:]+$/.test(result)) throw new Error('Nome ou cidade do recebedor inválido.');
  return result;
}
export const PixSettings = z.object({ type: PixType, key: z.string().max(140), receiverName: z.string().max(100), receiverCity: z.string().max(100) }).strict().transform((v, ctx) => {
  try { return { type: v.type, key: normalizePixKey(v.type, v.key), receiverName: normalizeReceiver(v.receiverName, 25), receiverCity: normalizeReceiver(v.receiverCity, 15) }; }
  catch { ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Dados Pix inválidos.' }); return z.NEVER; }
});

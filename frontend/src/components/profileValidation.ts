import type { User } from '../types';

export type ProfileDraft = Pick<User, 'name' | 'phone' | 'address' | 'pixKey' | 'defaultInterestRate'>;

const VALID_BR_DDDS = new Set([11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99]);

export function formatBrazilPhone(value: string) {
  const pasted = value.replace(/\D/g, '');
  const digits = (pasted.length === 13 && pasted.startsWith('55') ? pasted.slice(2) : pasted).slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  const ddd = digits.slice(0, 2);
  const local = digits.slice(2);
  return local.length <= 8 ? `(${ddd}) ${local}` : `(${ddd}) ${local.slice(0, 5)}-${local.slice(5)}`;
}

export function isValidBrazilPhone(value?: string) {
  if (!value?.trim()) return true;
  const digits = value.replace(/\D/g, '');
  return digits.length === 11 && digits[2] === '9' && VALID_BR_DDDS.has(Number(digits.slice(0, 2)));
}

export function pixType(value: string) {
  const normalized = value.trim();
  if (!normalized) return '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return 'E-mail';
  const digits = normalized.replace(/\D/g, '');
  if (digits.length === 11) return 'CPF ou telefone';
  if (digits.length === 14) return 'CNPJ';
  if (/^[0-9a-f-]{32,36}$/i.test(normalized)) return 'Chave aleatória';
  if (normalized.startsWith('+')) return 'Telefone';
  return 'Chave Pix';
}

export function profileFieldChanged(a: ProfileDraft, b: ProfileDraft) {
  return a.name.trim() !== b.name.trim()
    || (a.phone || '').replace(/\D/g, '') !== (b.phone || '').replace(/\D/g, '')
    || (a.address || '') !== (b.address || '')
    || (a.pixKey || '') !== (b.pixKey || '')
    || Number(a.defaultInterestRate || 0) !== Number(b.defaultInterestRate || 0);
}

export function isValidPixKey(value?: string) {
  const key = value?.trim() || '';
  return !key || (key.length >= 3 && key.length <= 140 && !/\s/.test(key));
}

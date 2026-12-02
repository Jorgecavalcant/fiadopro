import { cpfProblem } from '../components/marketing/party';
export const isValidCpf = (value: string): boolean => /^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(value) && !cpfProblem(value);
export function isValidCnpj(value: string): boolean {
  if (!/^(?:[A-Za-z0-9]{12}\d{2}|[A-Za-z0-9]{2}\.[A-Za-z0-9]{3}\.[A-Za-z0-9]{3}\/[A-Za-z0-9]{4}-\d{2})$/.test(value)) return false;
  const doc = value.toUpperCase().replace(/[.\/-]/g, '');
  if (/^(\d)\1{13}$/.test(doc)) return false;
  const dv = (weights: number[]) => { const rest = weights.reduce((sum, w, i) => sum + (doc.charCodeAt(i) - 48) * w, 0) % 11; return rest < 2 ? 0 : 11 - rest; };
  return dv([5,4,3,2,9,8,7,6,5,4,3,2]) === Number(doc[12]) && dv([6,5,4,3,2,9,8,7,6,5,4,3,2]) === Number(doc[13]);
}
export function maskCpf(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  return d.slice(0, 3) + (d.length > 3 ? '.' + d.slice(3, 6) : '') + (d.length > 6 ? '.' + d.slice(6, 9) : '') + (d.length > 9 ? '-' + d.slice(9, 11) : '');
}
export const redactCpf = (value: string): string => value.replace(/\D/g, '').length === 11 ? `***.***.***-${value.replace(/\D/g, '').slice(-2)}` : '';

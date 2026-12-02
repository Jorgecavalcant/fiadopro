import { cpfProblem, cnpjProblem } from '../components/marketing/party';
export const isValidCpf = (value: string): boolean => /^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(value) && !cpfProblem(value);
export const isValidCnpj = (value: string): boolean => /^(?:\d{14}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(value) && !cnpjProblem(value);
export function maskCpf(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  return d.slice(0, 3) + (d.length > 3 ? '.' + d.slice(3, 6) : '') + (d.length > 6 ? '.' + d.slice(6, 9) : '') + (d.length > 9 ? '-' + d.slice(9, 11) : '');
}
export const redactCpf = (value: string): string => value.replace(/\D/g, '').length === 11 ? `***.***.***-${value.replace(/\D/g, '').slice(-2)}` : '';

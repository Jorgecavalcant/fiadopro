import { z } from 'zod';
import { cpfDigits } from './sponsorParty.js';

const cpf = (value: string) => {
  if (!/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(value)) return false;
  try { cpfDigits(value); return true; } catch { return false; }
};
export function validCnpj(value: string): boolean {
  if (!/^(?:[A-Za-z0-9]{12}\d{2}|[A-Za-z0-9]{2}\.[A-Za-z0-9]{3}\.[A-Za-z0-9]{3}\/[A-Za-z0-9]{4}-\d{2})$/.test(value)) return false;
  const doc = value.toUpperCase().replace(/[./-]/g, '');
  if (/^(\d)\1{13}$/.test(doc)) return false;
  const digit = (base: string, weights: number[]) => { const rest = weights.reduce((sum, weight, i) => sum + (base.charCodeAt(i) - 48) * weight, 0) % 11; return rest < 2 ? 0 : 11 - rest; };
  return digit(doc, [5,4,3,2,9,8,7,6,5,4,3,2]) === Number(doc[12]) && digit(doc, [6,5,4,3,2,9,8,7,6,5,4,3,2]) === Number(doc[13]);
}
const text = z.string().trim().max(255);
const required = text.min(1, 'Preencha os campos obrigatórios.');
export const RegistrationDataSchema = z.discriminatedUnion('personType', [
  z.object({ personType: z.literal('PF'), cpf: z.string().refine((value) => value.trim() === '' || cpf(value), 'Confira o CPF.') }).strict(),
  z.object({ personType: z.literal('PJ'), cnpj: z.string().refine(validCnpj, 'Confira o CNPJ.'), razaoSocial: required, nomeFantasia: text, cnae: text, atividade: text,
    endereco: z.object({ cep: required.regex(/^\d{5}-?\d{3}$/, 'Confira o CEP.'), rua: required, numero: required, complemento: required, bairro: required, cidade: required, uf: required.regex(/^[A-Za-z]{2}$/, 'Confira a UF.') }).strict(),
    socio: z.object({ nome: required, cpf: z.string().refine(cpf, 'Confira o CPF do sócio.'), email: z.union([z.string().trim().email().max(255), z.literal('')]).optional() }).strict(),
    outrosSocios: z.array(text).max(29).optional(),
  }).strict(),
]);

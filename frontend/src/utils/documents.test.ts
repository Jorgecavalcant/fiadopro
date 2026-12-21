import { describe, expect, it } from 'vitest';
import { isValidCpf, isValidCnpj, maskCpf, redactCpf } from './documents';
describe('documentos', () => {
  it('valida formato, dígitos e repetições', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-26')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('529x98224725')).toBe(false);
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
    expect(isValidCnpj('11.111.111/1111-11')).toBe(false);
    expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true);
    expect(isValidCnpj('12.ABC.345/01DE-36')).toBe(false);
  });
  it('formata entrada e oculta CPF em leitura', () => {
    expect(maskCpf('1234')).toBe('123.4');
    expect(maskCpf('52998224725')).toBe('529.982.247-25');
    expect(redactCpf('52998224725')).toBe('***.***.***-25');
  });
});

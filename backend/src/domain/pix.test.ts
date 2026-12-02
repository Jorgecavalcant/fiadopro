import { describe, expect, it } from 'vitest';
import { normalizePixKey, PixSettings } from './pix.js';

describe('dados Pix', () => {
  it.each([
    ['CPF', '529.982.247-25', '52998224725'],
    ['CNPJ', '04.252.011/0001-10', '04252011000110'],
    ['CNPJ', '12.ABC.345/01DE-35', '12ABC34501DE35'],
    ['PHONE', '(11) 91234-5678', '+5511912345678'],
    ['EMAIL', ' EXEMPLO@TESTE.COM ', 'exemplo@teste.com'],
    ['RANDOM', '123E4567-E12B-12D1-A456-426655440000', '123e4567-e12b-12d1-a456-426655440000'],
  ] as const)('normaliza %s', (type, input, expected) => expect(normalizePixKey(type, input)).toBe(expected));
  it.each([['CPF','11111111111'], ['CPF','52998224726'], ['CNPJ','04252011000111'], ['PHONE','123'], ['EMAIL','foo@'], ['RANDOM','xyz']] as const)('rejeita %s inválido', (type, value) => expect(() => normalizePixKey(type, value)).toThrow());
  it('normaliza recebedor e rejeita campos extras', () => {
    const base = { type: 'EMAIL', key: 'a@b.com', receiverName: 'José Silva', receiverCity: 'São Paulo' };
    expect(PixSettings.parse(base)).toMatchObject({ receiverName: 'JOSE SILVA', receiverCity: 'SAO PAULO' });
    expect(PixSettings.safeParse({ ...base, owner: 'outro' }).success).toBe(false);
  });
});

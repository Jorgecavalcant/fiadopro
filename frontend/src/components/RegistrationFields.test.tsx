/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { registrationErrors } from './RegistrationFields';

describe('registrationErrors CPF PF', () => {
  it('aceita CPF vazio e rejeita CPF inválido', () => {
    expect(registrationErrors({ personType: 'PF', cpf: '' })).toEqual({});
    expect(registrationErrors({ personType: 'PF', cpf: '529.982.247-25' })).toEqual({});
    expect(registrationErrors({ personType: 'PF', cpf: '111.111.111-11' }).cpf).toBe('Confira o CPF.');
    expect(registrationErrors({ personType: 'PF', cpf: '123' }).cpf).toBe('Confira o CPF.');
  });
});

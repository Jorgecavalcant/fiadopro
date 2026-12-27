import { describe, expect, it } from 'vitest';
import { customerNameError, customerPhoneError } from './customerFormValidation';

describe('customer form validation', () => {
  it('keeps the required name message', () => {
    expect(customerNameError('  ')).toBe('Informe o nome');
    expect(customerNameError('Ana')).toBeNull();
  });

  it('accepts Brazilian phones with DDD and rejects other digit counts', () => {
    expect(customerPhoneError('(11) 99999-1234')).toBeNull();
    expect(customerPhoneError('(11) 3333-1234')).toBeNull();
    expect(customerPhoneError('')).toBeNull();
    expect(customerPhoneError('abc')).toBe('Informe um telefone brasileiro válido com DDD');
    expect(customerPhoneError('123')).toBe('Informe um telefone brasileiro válido com DDD');
  });
});

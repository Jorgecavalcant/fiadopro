import { describe, expect, it } from 'vitest';
import { getJwtSecret } from './jwt.js';

describe('getJwtSecret', () => {
  it('accepts a 32-character secret', () => {
    const secret = 'a'.repeat(32);

    expect(getJwtSecret(secret)).toBe(secret);
  });

  it.each([undefined, '', '   ', 'a'.repeat(31)])('rejects missing or short secrets', (secret) => {
    expect(() => getJwtSecret(secret)).toThrow(
      'JWT_SECRET ausente ou inválido: configure um segredo com pelo menos 32 caracteres.',
    );
  });
});

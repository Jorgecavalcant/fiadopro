import { describe, expect, it } from 'vitest';
import { artDimensions, validateArtFile } from './artValidation';

describe('validateArtFile', () => {
  it('aceita JPG dentro do limite para cada tipo de arte', () => {
    const file = { name: 'campanha.jpg', size: 800_000, type: 'image/jpeg' };
    expect(validateArtFile(file, 'faixa')).toBeNull();
    expect(validateArtFile(file, 'tela_cheia')).toBeNull();
  });

  it('mostra erro de tamanho associado à arte da faixa', () => {
    expect(
      validateArtFile({ name: 'faixa.png', size: 2 * 1024 * 1024 + 1, type: 'image/png' }, 'faixa'),
    ).toMatch(/Arte da faixa:.*2 MB/);
  });

  it('mostra erro de formato associado à arte de tela cheia', () => {
    expect(
      validateArtFile({ name: 'tela.gif', size: 1000, type: 'image/gif' }, 'tela_cheia'),
    ).toMatch(/Arte de tela cheia:.*JPG, PNG ou WebP/);
  });

  it('detecta proporção incompatível especificamente para cada espaço', () => {
    expect(artDimensions(1200, 1600, 'faixa').ratioMismatch).toBe(true);
    expect(artDimensions(1200, 1600, 'tela_cheia').ratioMismatch).toBe(true);
    expect(artDimensions(358, 92, 'faixa').ratioMismatch).toBe(false);
    expect(artDimensions(390, 844, 'tela_cheia').ratioMismatch).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { isShareCancellation } from './pdfExport';

describe('cancelamento do compartilhamento de PDF', () => {
  it('reconhece cancelamento e dispensa aviso de falha', () => {
    expect(isShareCancellation(new Error('Share canceled'))).toBe(true);
    expect(isShareCancellation(new Error('User dismissed share sheet'))).toBe(true);
  });

  it('preserva falhas reais da geração e do compartilhamento', () => {
    expect(isShareCancellation(new Error('Filesystem write failed'))).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { queryMock, sqlMock, auditMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
  sqlMock: vi.fn(),
  auditMock: vi.fn(),
}));

vi.mock('../config/database.js', () => ({
  query: queryMock,
  getClient: vi.fn(),
}));

vi.mock('./adminAudit.js', () => ({
  insertAuditEntry: auditMock,
  withTransaction: (work: (sql: typeof sqlMock) => Promise<unknown>) => work(sqlMock),
}));

import { updateCreative } from './sponsorAdmin.js';

const currentCreative = {
  id: 'creative-1',
  tipo: 'imagem',
  slot: 'faixa',
  titulo: 'Oferta',
  media_url: '/api/sponsors/media/media-1',
  media_origem: 'upload',
  media_id: 'media-1',
  status: 'rascunho',
  slots: ['faixa'],
};

function input(media_url: string) {
  return {
    tipo: 'imagem' as const,
    slot: 'faixa' as const,
    media_url,
    link_destino: 'https://exemplo.test',
    titulo: 'Oferta nova',
    texto_alt: 'Oferta nova',
    zoom: 1.2,
    x: 40,
    y: 60,
  };
}

describe('updateCreative', () => {
  beforeEach(() => {
    queryMock.mockReset();
    auditMock.mockReset().mockResolvedValue(undefined);
    sqlMock.mockReset().mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT c.id')) return { rows: [currentCreative] };
      if (sql.includes('UPDATE sponsor_creatives')) {
        return {
          rows: [{ id: 'creative-1', tipo: 'imagem', slot: 'faixa', titulo: 'Oferta nova' }],
        };
      }
      return { rows: [] };
    });
  });

  it('mantém mídia e origem de upload ao atualizar os metadados da arte', async () => {
    await updateCreative('admin-1', 'creative-1', input(currentCreative.media_url));

    const update = sqlMock.mock.calls.find(([sql]) =>
      String(sql).includes('UPDATE sponsor_creatives'),
    );
    expect(update?.[1]?.[3]).toBe(currentCreative.media_url);
    expect(update?.[1]?.[10]).toBe(true);
    expect(String(update?.[0])).toContain('CASE WHEN $11 THEN media_id ELSE NULL END');
  });

  it('recusa caminho relativo que não corresponde à mídia atual', async () => {
    await expect(
      updateCreative('admin-1', 'creative-1', input('/api/sponsors/media/outro-id')),
    ).rejects.toThrow(/https/);

    expect(
      sqlMock.mock.calls.some(([sql]) => String(sql).includes('UPDATE sponsor_creatives')),
    ).toBe(false);
  });
});

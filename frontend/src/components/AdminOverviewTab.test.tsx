/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminOverviewTab } from './AdminOverviewTab';

const report = {
  success: true,
  from: '2026-04-01',
  to: '2026-04-30',
  preset: '30',
  type: null,
  usuariosAtivos: 17,
  clientes: 23,
  lancamentos: 41,
  volumeConfirmado: 88.5,
  contasBloqueadas: 3,
  contasEncerradas: 5,
  mrr: 45,
  assinantesAtivos: 2,
  cancelamentosPeriodo: 1,
  falhasPagamentoPeriodo: 3,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('visão geral', () => {
  it('não mostra o atalho de análise futura com IA', async () => {
    const fetchMock = vi.fn(async (_url: string) => ({
      ok: true,
      json: async () => report,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    await act(async () => {
      root.render(<AdminOverviewTab />);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(document.body.textContent).not.toContain('Analisar com IA');
    expect(document.body.textContent).not.toContain('Em breve');

    const callsBefore = fetchMock.mock.calls.length;
    expect(callsBefore).toBeGreaterThan(0);

    expect(fetchMock.mock.calls.length).toBe(callsBefore);
    const urls = fetchMock.mock.calls.map((call) => String(call));
    expect(urls.some((url) => url.includes('/ai'))).toBe(false);

    act(() => root.unmount());
  });

  it('mostra mensagem amigável se a API falhar ao carregar', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: { message: 'invalid input syntax for type integer: "17.96"' } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    await act(async () => root.render(<AdminOverviewTab />));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(document.body.textContent).toContain('Não foi possível carregar a visão geral. Tente novamente.');
    expect(document.body.textContent).not.toContain('invalid input syntax');
    act(() => root.unmount());
  });

  it('mostra mensagem amigável se a exportação falhar', async () => {
    const fetchMock = vi.fn(async (url: string) => url.includes('/export')
      ? { ok: false, blob: async () => new Blob(), json: async () => ({ error: { message: 'PostgreSQL error' } }) }
      : { ok: true, json: async () => report });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    await act(async () => root.render(<AdminOverviewTab />));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Exportar PDF'))!;
    await act(async () => button.click());
    expect(document.body.textContent).toContain('Não foi possível exportar a visão geral. Tente novamente.');
    expect(document.body.textContent).not.toContain('PostgreSQL error');
    act(() => root.unmount());
  });
});

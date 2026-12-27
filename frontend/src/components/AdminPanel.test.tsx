/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdminPanel from './AdminPanel';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';

function user(id: string, name: string) {
  return {
    id,
    email: `${name}@example.test`,
    full_name: name,
    phone: null,
    avatar_url: null,
    role: 'admin',
    is_active: true,
    created_at: '2026-10-29',
    updated_at: '2026-10-29',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.removeItem('fp-admin-section');
  document.body.innerHTML = '';
});

describe('painel admin — bloquear a própria linha', () => {
  it('desabilita o bloqueio na linha do admin logado e mantém o do outro', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => ({
        ok: true,
        json: async () =>
          String(input).includes(`/users/${OTHER_ID}`)
            ? { success: true, user: user(OTHER_ID, 'Outro') }
            : {
                success: true,
                users: [user(ADMIN_ID, 'Eu'), user(OTHER_ID, 'Outro')],
                meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
              },
      })),
    );

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    await act(async () => {
      root.render(<AdminPanel currentUserId={ADMIN_ID} />);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const own = document.querySelector(
      'button[aria-label="Bloquear a própria conta"]',
    ) as HTMLButtonElement | null;
    const other = document.querySelector(
      'button[aria-label="Bloquear acesso"]',
    ) as HTMLButtonElement | null;

    expect(own).not.toBeNull();
    expect(own?.disabled).toBe(true);
    expect(other).not.toBeNull();
    expect(other?.disabled).toBe(false);

    await act(async () => {
      other?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain('Motivo');
    expect(document.body.textContent).toContain(
      'Não cole CPF, senha ou chave Pix nesta observação.',
    );

    act(() => root.unmount());
  });
});

describe('painel admin — privacidade da lista', () => {
  it('exibe somente os valores mascarados recebidos pela listagem', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          success: true,
          users: [
            { ...user(OTHER_ID, 'Jorge C.'), email: 'j***@example.test', phone: '********4321' },
          ],
          meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
        }),
      })),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    await act(async () => {
      root.render(<AdminPanel />);
    });
    expect(document.body.textContent).toContain('j***@example.test');
    expect(document.body.textContent).not.toContain('Jorge C.@example.test');
    act(() => root.unmount());
  });
});

describe('painel admin — abas', () => {
  it('organiza as seções nos três grupos e preserva a seleção ao remontar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => ({
        ok: true,
        json: async () =>
          String(input).includes('/admin/sponsors/board')
            ? { rows: [] }
            : String(input).includes('/admin/sponsors/summary')
              ? {
                  summary: {
                    patrocinadores_ativos: 0,
                    patrocinadores_total: 0,
                    vencendo_7: 0,
                    exibicoes: 0,
                    cliques: 0,
                    ctr: 0,
                    mes_nome: 'novembro',
                  },
                }
              : String(input).includes('/audit')
                ? { success: true, entries: [], meta: { totalPages: 1 } }
                : String(input).includes('/overview')
                  ? {
                      success: true,
                      from: '2026-10-01',
                      to: '2026-10-29',
                      usuariosAtivos: 0,
                      clientes: 0,
                      lancamentos: 0,
                      volumeConfirmado: 0,
                      contasBloqueadas: 0,
                      contasEncerradas: 0,
                      mrr: 0,
                      assinantesAtivos: 0,
                      cancelamentosPeriodo: 0,
                      falhasPagamentoPeriodo: 0,
                    }
                  : {
                      success: true,
                      users: [],
                      meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
                    },
      })),
    );

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    await act(async () => {
      root.render(<AdminPanel />);
    });

    expect(document.body.textContent).toContain('Contas');
    expect(document.body.textContent).toContain('Operação');
    expect(document.body.textContent).toContain('Configurações');
    expect(document.body.textContent).not.toContain('Relatórios');
    expect(document.querySelectorAll('.fp-admin-tabs [role="tab"]')).toHaveLength(2);
    const operations = document.getElementById('admin-group-operations') as HTMLButtonElement;
    await act(async () => {
      operations.click();
    });
    expect(document.querySelectorAll('.fp-admin-tabs [role="tab"]')).toHaveLength(5);
    const audit = document.getElementById('admin-tab-audit') as HTMLButtonElement;
    await act(async () => {
      audit.click();
    });
    expect(document.querySelectorAll('h2').length).toBe(1);
    expect(window.sessionStorage.getItem('fp-admin-section')).toBe('audit');

    const settings = document.getElementById('admin-group-settings') as HTMLButtonElement;
    await act(async () => {
      settings.click();
    });
    expect(document.querySelectorAll('.fp-admin-tabs [role="tab"]')).toHaveLength(2);
    expect(document.getElementById('admin-tab-marketing')).not.toBeNull();
    expect(document.getElementById('admin-tab-ai')).not.toBeNull();

    await act(async () => {
      settings.focus();
      settings.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(document.getElementById('admin-group-operations')?.getAttribute('aria-selected')).toBe(
      'true',
    );

    act(() => root.unmount());
    const secondRoot = createRoot(host);
    await act(async () => {
      secondRoot.render(<AdminPanel />);
    });
    expect(document.getElementById('admin-tab-overview')?.getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(document.body.textContent).toContain('Visão geral');
    act(() => secondRoot.unmount());
  });
});

describe('painel admin — revelar contato', () => {
  it('mantém a lista mascarada e busca o contato detalhado sob ação explícita', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => ({
        ok: true,
        json: async () =>
          String(input).includes(`/users/${OTHER_ID}`)
            ? {
                success: true,
                user: {
                  ...user(OTHER_ID, 'Jorge Cavalcante'),
                  email: 'jorge@example.test',
                  phone: '11999990000',
                },
              }
            : {
                success: true,
                users: [
                  {
                    ...user(OTHER_ID, 'Jorge C.'),
                    email: 'j***@example.test',
                    phone: '********0000',
                  },
                ],
                meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
              },
      })),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<AdminPanel />);
    });
    expect(document.body.textContent).toContain('j***@example.test');
    expect(document.body.textContent).not.toContain('jorge@example.test');
    await act(async () => {
      (
        Array.from(document.querySelectorAll('button')).find(
          (item) => item.textContent === 'Mostrar contato',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain('jorge@example.test');
    expect(document.body.textContent).toContain('11999990000');
    act(() => root.unmount());
  });
});

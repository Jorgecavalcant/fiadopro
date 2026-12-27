/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminAuditTab } from './AdminAuditTab';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('histórico de ações', () => {
  it('abre detalhes por um controle visível e nomeado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          success: true,
          entries: [
            {
              id: '1',
              created_at: '2026-11-29T12:00:00Z',
              action: 'user.block',
              reason: 'fraude',
              note: 'Revisão concluída',
              before_state: { is_active: true },
              after_state: { is_active: false },
              admin_name: 'Admin',
              target_name: 'Conta M.',
            },
          ],
          meta: { totalPages: 1 },
        }),
      })),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<AdminAuditTab />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const button = document.querySelector('button[aria-expanded="false"]') as HTMLButtonElement;
    expect(button.textContent).toBe('Ver detalhes');
    await act(async () => {
      button.click();
    });
    expect(document.body.textContent).toContain('Revisão concluída');
    expect(document.body.textContent).toContain('Antes');
    act(() => root.unmount());
  });
});

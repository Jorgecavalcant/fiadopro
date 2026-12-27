/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminTransactionsTab } from './AdminTransactionsTab';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('lançamentos administrativos', () => {
  it('traduz tipo e status para português na tabela', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          success: true,
          transactions: [
            {
              id: 1,
              owner_name: 'Conta teste',
              customer_name: 'Cliente teste',
              plan: 'PRO',
              type: 'DEBT',
              status: 'CONFIRMED',
              amount: 20,
              created_at: '2026-11-29T12:00:00Z',
            },
          ],
          meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
        }),
      })),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<AdminTransactionsTab />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain('Fiado');
    expect(document.body.textContent).toContain('Confirmado');
    expect(document.body.textContent).toContain('Plano');
    expect(document.body.textContent).toContain('PRO');
    expect(document.querySelectorAll('thead th')).toHaveLength(7);
    expect(document.body.textContent).not.toContain('DEBT');
    expect(document.body.textContent).not.toContain('CONFIRMED');
    act(() => root.unmount());
  });
});

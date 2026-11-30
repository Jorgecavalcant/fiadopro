/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminGrantsTab } from './AdminGrantsTab';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('planos e benefícios', () => {
  it('busca e seleciona uma conta mascarada e valida antes de enviar', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () =>
        String(input).includes('/users?search=')
          ? {
              success: true,
              users: [
                {
                  id: 'internal-id',
                  full_name: 'Marina A.',
                  email: 'm***@e***.com',
                  phone: '(11) 9****-3210',
                },
                {
                  id: 'second-id',
                  full_name: 'Rita B.',
                  email: 'r***@e***.com',
                  phone: '(11) 9****-9876',
                },
              ],
            }
          : {
              success: true,
              grants: [],
              promotions: [],
              ...(init?.method === 'POST' ? { grant: { plan: 'PRO', expiresAt: null } } : {}),
            },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<AdminGrantsTab />);
    });
    expect(document.querySelector('input#grant-user')).toBeNull();
    expect(document.querySelector('textarea#promo-ids')).toBeNull();
    expect(document.querySelectorAll('.fp-admin-grant-form')).toHaveLength(0);
    expect(document.querySelectorAll('.fp-admin-action-options button')).toHaveLength(2);

    await act(async () => {
      [...document.querySelectorAll('.fp-admin-action-options button')][0].dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    expect(document.querySelectorAll('.fp-admin-grant-form')).toHaveLength(1);
    expect(document.getElementById('promo-plan')).toBeNull();
    expect(
      (document.querySelector('button[type="submit"].fp-btn-primary') as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await act(async () => {
      document
        .getElementById('grant-note')
        ?.closest('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(document.body.textContent).toContain('Busque e selecione uma conta antes de conceder.');
    expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'POST')).toBe(false);

    const query = document.getElementById('grant-account-search') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        query,
        'Marina',
      );
      query.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (
        Array.from(document.querySelectorAll('button')).find(
          (button) => button.textContent === 'Buscar conta',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/users?search=Marina')),
    ).toBe(true);
    expect(document.body.textContent).toContain('m***@e***.com');
    await act(async () => {
      (
        Array.from(document.querySelectorAll('button')).find(
          (button) => button.textContent === 'Selecionar conta',
        ) as HTMLButtonElement
      ).click();
    });
    expect(document.body.textContent).toContain('Conta: Marina A.');
    expect(
      (
        Array.from(document.querySelectorAll('button')).find(
          (button) => button.textContent === 'Selecionada',
        ) as HTMLButtonElement
      ).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(document.body.textContent).toContain('Validade: Sem prazo');
    expect(document.body.textContent).toContain('Tipo: Cortesia');
    expect(document.body.textContent).not.toContain('internal-id');
    expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'POST')).toBe(false);

    await act(async () => {
      (
        Array.from(
          document.querySelectorAll('.fp-admin-action-options button'),
        )[1] as HTMLButtonElement
      ).click();
    });
    expect(document.querySelectorAll('.fp-admin-grant-form')).toHaveLength(1);
    expect(document.getElementById('promo-audience')).not.toBeNull();
    expect(document.getElementById('grant-kind')).toBeNull();
    const audience = document.getElementById('promo-audience') as HTMLSelectElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(
        audience,
        'selected',
      );
      audience.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(document.body.textContent).toContain('Uma lista ou toda a base');
    expect(document.querySelector('[aria-label="Contas selecionadas para a promoção"]')).toBeNull();
    expect(
      (document.querySelector('button[type="submit"].fp-btn-primary') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'POST')).toBe(false);
    act(() => root.unmount());
  });
});

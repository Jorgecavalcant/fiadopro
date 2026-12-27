/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CustomerInvitePanel from './CustomerInvitePanel';
import InviteSignup from '../pages/InviteSignup';
import { MemoryRouter } from 'react-router-dom';
import type { Customer } from '../types';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | undefined;
const customer = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Pessoa Exemplo',
  phone: '',
  email: 'pessoa@example.test',
} as Customer;

async function mount(node: React.ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(node);
  });
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('customer invite UI', () => {
  it('creates a seven-day link, masks its token, and copies the full link on request', async () => {
    const inviteUrl =
      'https://www.fiadopro.com.br/convite/fake-invite-token-for-ui-test-1234567890';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ link: inviteUrl, expiresAt: '2026-12-07T18:00:00.000Z' }),
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await mount(<CustomerInvitePanel customer={customer} onClose={() => undefined} />);
    const createButton = [...document.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Gerar convite'),
    )!;
    await act(async () => {
      createButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain('Copiar link');
    expect(document.body.textContent).toContain('Uso único');
    expect(document.body.textContent).not.toContain('fake-invite-token-for-ui-test');
    const copyButton = [...document.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Copiar link'),
    )!;
    await act(async () => {
      copyButton.click();
    });
    expect(writeText).toHaveBeenCalledWith(inviteUrl);
    expect(document.body.textContent).toContain('Link copiado');
  });

  it.each([
    [410, 'Este convite expirou'],
    [409, 'Este convite já foi usado'],
  ])('shows the public recovery message for HTTP %i', async (status, heading) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status,
        json: async () => ({
          error: { message: 'Peça um novo convite a quem compartilhou o link.' },
        }),
      }),
    );
    await mount(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        initialEntries={['/convite/fake-token-for-ui-test-123456789012345678901234']}
      >
        <InviteSignup />
      </MemoryRouter>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain(heading);
    expect(document.body.textContent).toContain('Peça um novo convite');
  });

  it('shows explicit confirmation after Google verified signup returns a linked account', async () => {
    let callback: ((value: { credential: string }) => void) | undefined;
    const google = {
      accounts: {
        id: {
          initialize: (options: { callback: (value: { credential: string }) => void }) => {
            callback = options.callback;
          },
          prompt: () => undefined,
        },
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'valid',
          recipientSummary: 'p***@e***',
          expiresAt: '2026-12-07T18:00:00.000Z',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ success: true, linked: true }),
      });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('google', google);
    await mount(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        initialEntries={['/convite/fake-token-for-ui-test-123456789012345678901234']}
      >
        <InviteSignup />
      </MemoryRouter>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const checkbox = document.querySelector<HTMLInputElement>('.fp-invite-consent input')!;
    await act(async () => {
      checkbox.click();
    });
    const continueButton = [...document.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Continuar com Google'),
    )!;
    await act(async () => {
      continueButton.click();
    });
    await act(async () => {
      callback?.({ credential: 'fake-google-token-for-ui-test' });
    });
    expect(document.body.textContent).toContain('Conta criada e vínculo confirmado');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

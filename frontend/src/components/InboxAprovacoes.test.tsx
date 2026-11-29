/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';

const { fetchInboxMock, fetchSentMock } = vi.hoisted(() => ({
  fetchInboxMock: vi.fn(),
  fetchSentMock: vi.fn(),
}));
vi.mock('../services/syncService', () => ({
  fetchInbox: fetchInboxMock,
  fetchSentPending: fetchSentMock,
  markNotificationRead: vi.fn().mockResolvedValue(true),
  approveTransaction: vi.fn(),
  rejectTransaction: vi.fn(),
  resendTransaction: vi.fn(),
}));

import InboxAprovacoes from './InboxAprovacoes';

let root: Root | undefined;
afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('Lembretes', () => {
  it('shows decision actions only for items returned by the approval inbox', async () => {
    fetchInboxMock.mockResolvedValue([
      {
        id: 'inbox-1',
        type: 'DEBT',
        status: 'PENDING',
        amount: 20,
        description: 'Compra',
        occurred_at: '2026-11-28T12:00:00Z',
        due_date: null,
        attachment: null,
        created_at: '',
        customer_name: 'Cliente',
        counterpart_name: 'Comerciante',
        counterpart_id: '',
        counterpart_phone: null,
      },
    ]);
    fetchSentMock.mockResolvedValue([]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(
        <InboxAprovacoes formatCurrency={(amount) => `R$ ${amount}`} onChanged={() => undefined} />,
      );
    });
    expect(document.body.textContent).toContain('Para você aprovar');
    expect(
      [...document.querySelectorAll('button')].some((button) =>
        button.textContent?.includes('Aprovar'),
      ),
    ).toBe(true);
    expect(
      [...document.querySelectorAll('button')].some((button) =>
        button.textContent?.includes('Recusar'),
      ),
    ).toBe(true);
  });

  it('shows author pending records without approve or reject actions', async () => {
    fetchInboxMock.mockResolvedValue([]);
    fetchSentMock.mockResolvedValue([
      {
        id: 'sent-1',
        type: 'DEBT',
        status: 'PENDING',
        amount: 20,
        description: 'Compra',
        occurred_at: '2026-11-28T12:00:00Z',
        due_date: null,
        attachment: null,
        created_at: '',
        customer_name: 'Cliente',
        counterpart_name: 'Cliente',
        counterpart_id: '',
        counterpart_phone: null,
        linked: true,
      },
    ]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(
        <InboxAprovacoes formatCurrency={(amount) => `R$ ${amount}`} onChanged={() => undefined} />,
      );
    });
    expect(document.body.textContent).toContain('Pendente de aprovação de Cliente');
    expect(document.body.textContent).toContain('Compra');
    expect(document.querySelector('button')?.textContent).not.toContain('Marcar como vista');
    expect(
      [...document.querySelectorAll('button')].map((button) => button.textContent),
    ).not.toContain('Aprovar');
    expect(
      [...document.querySelectorAll('button')].map((button) => button.textContent),
    ).not.toContain('Recusar');
    expect(document.body.textContent).toContain('Pendente de aprovação de Cliente');
  });

  it('shows a clear note when the customer has no linked account', async () => {
    fetchInboxMock.mockResolvedValue([]);
    fetchSentMock.mockResolvedValue([
      {
        id: 'sent-2',
        type: 'DEBT',
        status: 'PENDING',
        amount: 20,
        description: '',
        occurred_at: '2026-11-28T12:00:00Z',
        due_date: null,
        attachment: null,
        created_at: '',
        customer_name: 'Cliente sem conta',
        counterpart_name: 'Cliente sem conta',
        counterpart_id: '',
        counterpart_phone: null,
        linked: false,
      },
    ]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(
        <InboxAprovacoes formatCurrency={(amount) => `R$ ${amount}`} onChanged={() => undefined} />,
      );
    });
    expect(document.body.textContent).toContain(
      'Cliente sem conta ainda não tem conta no Fiado Pro. Este lançamento vale só para você.',
    );
  });
});

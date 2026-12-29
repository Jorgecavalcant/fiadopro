/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';

const { fetchInboxMock, fetchSentMock, readsMock, markReadMock } = vi.hoisted(() => ({
  fetchInboxMock: vi.fn(),
  fetchSentMock: vi.fn(),
  readsMock: vi.fn(),
  markReadMock: vi.fn(),
}));
vi.mock('../services/syncService', () => ({
  fetchInbox: fetchInboxMock,
  fetchSentPending: fetchSentMock,
  markNotificationRead: markReadMock,
  fetchNotificationReads: readsMock,
  approveTransaction: vi.fn(),
  rejectTransaction: vi.fn(),
  resendTransaction: vi.fn(),
}));
const { toastMock } = vi.hoisted(() => ({ toastMock: vi.fn() }));
vi.mock('../utils/toast', () => ({ showToast: toastMock }));

import InboxAprovacoes, { reminderDate, reminderTypeLabel } from './InboxAprovacoes';

let root: Root | undefined;
afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.innerHTML = '';
  vi.clearAllMocks();
  readsMock.mockResolvedValue([]);
  markReadMock.mockResolvedValue(true);
});

beforeEach(() => {
  readsMock.mockResolvedValue([]);
  markReadMock.mockResolvedValue(true);
});

describe('Lembretes', () => {
  it('traduz tipos de lançamento e mostra o motivo de recusa ao autor', async () => {
    fetchInboxMock.mockResolvedValue([]);
    fetchSentMock.mockResolvedValue([
      { id: 'rejected-1', type: 'PAYMENT', status: 'REJECTED', amount: 5, description: 'Parcela', occurred_at: '2026-11-28T12:00:00Z', due_date: null, attachment: null, created_at: '', customer_name: 'Ana', counterpart_name: 'Ana', counterpart_id: '', counterpart_phone: null, linked: true, rejection_reason: 'Valor não confere' },
      { id: 'rejected-2', type: 'ABATIMENTO', status: 'REJECTED', amount: 5, description: 'Troca', occurred_at: '2026-11-28T12:00:00Z', due_date: null, attachment: null, created_at: '', customer_name: 'Ana', counterpart_name: 'Ana', counterpart_id: '', counterpart_phone: null, linked: true },
    ]);
    const host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    await act(async () => { root?.render(<InboxAprovacoes formatCurrency={(amount) => `R$ ${amount}`} onChanged={() => undefined} />); });
    expect(host.textContent).toContain('Pagamento');
    expect(host.textContent).toContain('Abatimento');
    expect(host.textContent).toContain('Motivo da recusa: Valor não confere');
  });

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

  it('restores read state for sent notifications from the server', async () => {
    fetchInboxMock.mockResolvedValue([]);
    fetchSentMock.mockResolvedValue([{ id: 'sent-read', type: 'DEBT', status: 'PENDING', amount: 20, description: '', occurred_at: '2026-11-28T12:00:00Z', due_date: null, attachment: null, created_at: '', customer_name: 'Ana', counterpart_name: 'Ana', counterpart_id: '', counterpart_phone: null, linked: true, is_read: true }]);
    readsMock.mockResolvedValue(['sent-read']);
    const host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    await act(async () => { root?.render(<InboxAprovacoes formatCurrency={(amount) => `R$ ${amount}`} onChanged={() => undefined} />); });
    expect([...document.querySelectorAll('button')].some((button) => button.textContent?.includes('Marcar como vista'))).toBe(false);
  });

  it('keeps sent item unread and shows a notice when marking it fails', async () => {
    fetchInboxMock.mockResolvedValue([]);
    fetchSentMock.mockResolvedValue([{ id: 'sent-fail', type: 'DEBT', status: 'PENDING', amount: 20, description: '', occurred_at: '2026-11-28T12:00:00Z', due_date: null, attachment: null, created_at: '', customer_name: 'Ana', counterpart_name: 'Ana', counterpart_id: '', counterpart_phone: null, linked: true }]);
    markReadMock.mockResolvedValue(false);
    const host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    await act(async () => { root?.render(<InboxAprovacoes formatCurrency={(amount) => `R$ ${amount}`} onChanged={() => undefined} />); });
    await act(async () => { [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.includes('Marcar como vista'))?.click(); });
    expect(toastMock).toHaveBeenCalledWith('Não foi possível marcar como vista. Tente novamente.');
    expect([...document.querySelectorAll('button')].some((button) => button.textContent?.includes('Marcar como vista'))).toBe(true);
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
it('localiza os tipos e as datas dos lembretes em inglês', () => {
  expect(reminderTypeLabel('PAYMENT', 'en')).toBe('Payment');
  expect(reminderDate('2026-12-29T12:00:00Z', 'en')).toBe('12/29/2026');
  expect(reminderDate('2026-12-29T12:00:00Z', 'pt-BR')).toBe('29/12/2026');
});

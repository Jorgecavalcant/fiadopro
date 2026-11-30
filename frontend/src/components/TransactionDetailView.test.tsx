/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { fetchHistory } = vi.hoisted(() => ({ fetchHistory: vi.fn() }));
vi.mock('../services/syncService', () => ({ fetchTransactionHistory: fetchHistory }));

import TransactionDetailView from './TransactionDetailView';
import type { TransactionHistoryEvent } from '../services/syncService';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

const created = {
  id: 'event-created',
  type: 'CREATED' as const,
  actor: { id: 'creator-id', displayName: 'Marina' },
  occurredAt: '2026-11-30T12:14:00Z',
  note: null,
};

async function render(
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED',
  events: TransactionHistoryEvent[],
) {
  fetchHistory.mockResolvedValue(events);
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <TransactionDetailView
        transaction={{
          id: 'tx-1',
          customerId: 'customer-1',
          amount: 186.4,
          type: 'DEBT',
          description: 'Compra de mercadorias',
          timestamp: Date.parse('2026-11-30T12:14:00Z'),
          dueDate: Date.parse('2026-12-07T12:00:00Z'),
          status,
        }}
        customer={{ id: 'customer-1', name: 'Bia', phone: '', createdAt: 0 }}
        user={{ id: 'viewer-id', name: 'Rui', email: 'unused@example.test' }}
        formatCurrency={(amount) => `R$ ${amount.toFixed(2).replace('.', ',')}`}
        onBack={() => undefined}
        onEdit={() => undefined}
        onCancel={async () => undefined}
        canCancel={false}
      />,
    );
    await Promise.resolve();
  });
  return host;
}

describe('detalhe do lançamento', () => {
  it('mostra pendência e espera sem presumir quem aprova', async () => {
    const host = await render('PENDING', [created]);
    expect(host.textContent).toContain('Pendente');
    expect(host.textContent).toContain('Lançamento criado Marina');
    expect(host.textContent).toContain('Aguardando aprovação');
    expect(host.textContent).toContain('A outra parte ainda não respondeu.');
    expect(host.textContent).not.toContain('Bia precisa confirmar');
    expect(host.textContent).toContain('R$ 186,40');
  });

  it('mostra a confirmação em português e identifica a si como Você', async () => {
    const approved = await render('CONFIRMED', [
      created,
      {
        id: 'event-approved',
        type: 'APPROVED',
        actor: { id: 'viewer-id', displayName: 'Rui da Silva' },
        occurredAt: '2026-11-30T13:02:00Z',
        note: null,
      },
    ]);
    expect(approved.textContent).toContain('Confirmado');
    expect(approved.textContent).toContain('Lançamento confirmado por Você');
    expect(approved.textContent).not.toContain('APPROVED');
  });

  it('mostra a recusa com motivo em português', async () => {
    const rejected = await render('REJECTED', [
      created,
      {
        id: 'event-rejected',
        type: 'REJECTED',
        actor: { id: 'viewer-id', displayName: 'Rui' },
        occurredAt: '2026-11-30T13:02:00Z',
        note: 'Valor combinado era R$ 168,40.',
      },
    ]);
    expect(rejected.textContent).toContain('Recusado');
    expect(rejected.textContent).toContain('Motivo: Valor combinado era R$ 168,40.');
    expect(rejected.textContent).not.toContain('REJECTED');
  });
});

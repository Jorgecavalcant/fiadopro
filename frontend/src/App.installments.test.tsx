/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InstallmentGroupCard } from './App';
import { Transaction } from './types';

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  root?.unmount();
  root = undefined;
  host?.remove();
  host = undefined;
  vi.clearAllMocks();
});

const debt: Transaction = {
  id: 'debt-1',
  customerId: 'customer-1',
  amount: 100,
  type: 'DEBT',
  description: 'Parcela 1/1',
  timestamp: Date.now(),
  status: 'CONFIRMED',
  installmentNumber: 1,
  totalInstallments: 1,
  installmentGroupId: 'group-1',
};

function renderCard(paid: boolean) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const onPayInstallment = vi.fn();
  act(() => {
    root?.render(
      <InstallmentGroupCard
        group={{
          groupId: 'group-1',
          baseDescription: 'Empréstimo teste',
          totalInstallments: 1,
          installmentValue: 100,
          totalAmount: 100,
          totalPaid: paid ? 100 : 0,
          remaining: paid ? 0 : 100,
          paidTransactionIds: paid ? new Set(['debt-1']) : new Set(),
          remainingByTransactionId: new Map([['debt-1', paid ? 0 : 100]]),
          firstDate: debt.timestamp,
          installments: [debt],
        }}
        formatCurrency={(value) => `R$ ${value.toFixed(2)}`}
        t={{}}
        onPayInstallment={onPayInstallment}
        onSettleInstallmentGroup={vi.fn()}
      />,
    );
  });
  act(() => host?.querySelector('button')?.click());
  return { onPayInstallment };
}

describe('InstallmentGroupCard', () => {
  it('mantém Pendente e Pagar para parcela em aberto', () => {
    const { onPayInstallment } = renderCard(false);
    const row = host?.querySelector('tbody tr');

    expect(row?.textContent).toContain('Pendente');
    expect(row?.textContent).toContain('Pagar');
    act(() => row?.querySelector('button')?.click());
    expect(onPayInstallment).toHaveBeenCalledWith(debt);
  });

  it('mostra Pago e remove Pagar para parcela liquidada', () => {
    renderCard(true);
    const row = host?.querySelector('tbody tr');

    expect(row?.textContent).toContain('Pago');
    expect(row?.querySelector('button')).toBeNull();
  });
});

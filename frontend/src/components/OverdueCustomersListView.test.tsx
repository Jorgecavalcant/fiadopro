/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverdueCustomersListView } from './OverdueCustomersListView';

describe('OverdueCustomersListView', () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ''; });

  it('expande lançamentos e navega ao selecionar um deles', async () => {
    const navigateToTransaction = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(
      <OverdueCustomersListView
        rows={[{ id: 'customer-1', name: 'Ana Costa', balance: 85, count: 1, transactions: [{ id: 'tx-1', description: 'Compra de mercado', amount: 85, dueDate: Date.parse('2026-10-28T00:00:00Z'), daysOverdue: 1 }] }]}
        total={85}
        formatCurrency={(value) => `R$ ${value.toFixed(2)}`}
        navigateToCustomer={vi.fn()}
        navigateToTransaction={navigateToTransaction}
      />,
    ));
    expect(host.textContent).toContain('R$ 85.00');
    const customer = host.querySelector('.fp-overdue-customer-button') as HTMLButtonElement;
    await act(async () => customer.click());
    expect(host.textContent).toContain('Compra de mercado');
    expect(host.textContent).toContain('28/10/2026 · 1 dia de atraso');
    const transaction = [...host.querySelectorAll('.fp-overdue-transaction')][0] as HTMLButtonElement;
    await act(async () => transaction.click());
    expect(navigateToTransaction).toHaveBeenCalledWith('customer-1', 'tx-1');
  });
});

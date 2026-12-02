/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { QuickAction } from './ui/QuickAction';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  document.body.innerHTML = '';
});

function render(node: React.ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root?.render(node);
  });
  return host;
}

const appSource = readFileSync(resolve(__dirname, '../App.tsx'), 'utf8');

describe('ações Me deve / Me pagaram na ficha e no Acesso Rápido', () => {
  it('a ficha usa as ações reais para dívida e recebimento', () => {
    expect(appSource).toContain('label="Me devem" tone="debt"');
    expect(appSource).toContain('label="Recebi" tone="paid"');
    expect(appSource).toContain("setTransactionType('ABATIMENTO')");
    expect(appSource).toContain("setTransactionType('REFUND')");
  });

  it('Acesso Rápido oferece as duas opções e seleciona o tipo', () => {
    const sheet = readFileSync(resolve(__dirname, 'QuickEntrySheet.tsx'), 'utf8');
    expect(sheet).toContain('title="Me devem"');
    expect(sheet).toContain('title="Recebi"');
    expect(sheet).toContain("onType('DEBT')");
    expect(sheet).toContain("onType('PAYMENT')");
    expect(sheet).toContain('onCustomer(customer)');
  });

  it.each([
    ['home FAB', 'setIsQuickAddOpen(true)'],
    ['home Me devem', "setQuickAddType('DEBT')"],
    ['home Recebi', "setQuickAddType('PAYMENT')"],
  ])('atalho de %s mantém um fluxo de seleção de cliente antes do lançamento', (_path, marker) => {
    expect(appSource).toContain(marker);
    expect(appSource).toContain('openQuickTransactionForCustomer(customer.id, quickAddType)');
    expect(appSource).toContain('setSelectedCustomerId(customerId)');
    expect(appSource).toContain('pendingQuickTransactionOpen.current = true');
    expect(appSource).toContain('setActiveView(AppView.CUSTOMER_DETAIL)');
    expect(appSource).toContain('window.setTimeout(() => setIsTransactionModalOpen(true), 0)');
  });

  it('seleção do cliente vinculado usa o cliente como destino e mantém a decisão PENDING no envio', () => {
    expect(appSource).toContain('openQuickTransactionForCustomer(customer.id, quickAddType)');
    expect(appSource).toContain('setSelectedCustomerId(customerId)');
    const transactionRoute = readFileSync(
      resolve(__dirname, '../../../backend/src/routes/transactions.ts'),
      'utf8',
    );
    expect(transactionRoute).toContain("const status = c.linked_user_id ? 'PENDING' : 'CONFIRMED'");
  });

  it('QuickAction apresenta rótulos, cores e aciona o callback', () => {
    const calls: string[] = [];
    const host = render(
      <>
        <QuickAction icon={ArrowUpRight} label="Me devem" tone="debt" onClick={() => calls.push('DEBT')} />
        <QuickAction icon={ArrowDownLeft} label="Recebi" tone="paid" onClick={() => calls.push('PAYMENT')} />
      </>,
    );
    const debt = host.querySelector<HTMLButtonElement>('button[aria-label="Me devem"]');
    const paid = host.querySelector<HTMLButtonElement>('button[aria-label="Recebi"]');
    expect(debt?.querySelector('.fp-quick-pill--debt svg')).toBeTruthy();
    expect(paid?.querySelector('.fp-quick-pill--paid svg')).toBeTruthy();
    act(() => { debt?.click(); paid?.click(); });
    expect(calls).toEqual(['DEBT', 'PAYMENT']);
  });
});

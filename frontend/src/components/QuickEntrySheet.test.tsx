/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickEntrySheet } from './QuickEntrySheet';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = undefined;
  document.body.innerHTML = '';
});

async function render(step: 1 | 2, onBack: () => void) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <QuickEntrySheet
        step={step}
        type="DEBT"
        search=""
        customers={[]}
        formatCurrency={(amount) => `R$ ${amount.toFixed(2)}`}
        onType={vi.fn()}
        onBack={onBack}
        onSearch={vi.fn()}
        onCustomer={vi.fn()}
        onNew={vi.fn()}
        onClose={vi.fn()}
      />,
    );
  });
}

describe('acesso rápido', () => {
  it('permite voltar da seleção de cliente para a escolha do tipo', async () => {
    const onBack = vi.fn();
    await render(2, onBack);

    const button = document.body.querySelector<HTMLButtonElement>('button[aria-label="Voltar"]');
    expect(button).not.toBeNull();
    await act(async () => button?.click());
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('não mostra voltar na primeira etapa', async () => {
    await render(1, vi.fn());
    expect(document.body.querySelector('button[aria-label="Voltar"]')).toBeNull();
  });
});

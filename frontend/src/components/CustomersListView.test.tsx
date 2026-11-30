/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CustomersListView from './CustomersListView';
import type { CustomerWithBalance } from '../types';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
});

describe('CustomersListView status', () => {
  it('indicates inactive customers and offers reactivation', async () => {
    const customer = { id: 'inactive', name: 'Cliente Pausado', phone: '', createdAt: Date.now(), isActive: false, balance: 0, rawBalance: 0, lastActivity: 0, isOverdue: false } as CustomerWithBalance;
    const onToggleActive = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root?.render(<CustomersListView customers={[customer]} search="" onSearch={() => undefined} onOpen={() => undefined} onNew={() => undefined} formatCurrency={() => 'R$ 0,00'} planLimit={20} onToggleActive={onToggleActive} />));

    expect(document.body.textContent).toContain('Inativo');
    const action = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Reativar');
    expect(action).toBeDefined();
    await act(async () => action?.click());
    expect(onToggleActive).toHaveBeenCalledWith(customer);
  });
});

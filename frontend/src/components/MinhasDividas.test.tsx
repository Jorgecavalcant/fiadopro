/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCounterparts } from '../services/syncService';
import MinhasDividas from './MinhasDividas';

vi.mock('../services/syncService', () => ({ fetchCounterparts: vi.fn() }));

let root: Root | undefined;
afterEach(() => { root?.unmount(); root = undefined; document.body.innerHTML = ''; vi.clearAllMocks(); });

describe('Minhas dívidas', () => {
  it('destaca o total devido e oferece atualizar com texto', async () => {
    vi.mocked(fetchCounterparts).mockResolvedValue([
      { owner_id: '1', owner_name: 'Comércio A', owner_phone: null, owner_pix_key: null, customer_id: 'a', balance: '12.50', pending_count: 0, confirmed_count: 1, last_activity: null },
      { owner_id: '2', owner_name: 'Comércio B', owner_phone: null, owner_pix_key: null, customer_id: 'b', balance: '-4.00', pending_count: 0, confirmed_count: 1, last_activity: null },
    ]);
    const host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    await act(async () => { root?.render(<MinhasDividas formatCurrency={(value) => `R$ ${value.toFixed(2)}`} />); });
    expect(host.textContent).toContain('Total que devo');
    expect(host.textContent).toContain('R$ 12.50');
    const refresh = host.querySelector<HTMLButtonElement>('button[aria-label="Atualizar dívidas"]');
    expect(refresh?.textContent).toContain('Atualizar');
    await act(async () => { refresh?.click(); });
    expect(fetchCounterparts).toHaveBeenCalledTimes(2);
  });
});

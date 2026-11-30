/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import HelpView from './HelpView';

describe('Ajuda', () => {
  let root: Root | undefined;
  afterEach(() => {
    if (root) act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = '';
  });

  it('filtra o manual por busca e tema e mostra estado vazio', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root?.render(<HelpView />));
    const input = document.querySelector(
      'input[placeholder="Digite uma dúvida"]',
    ) as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        input,
        'parcelada',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(document.body.textContent).toContain('Compra parcelada');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        input,
        'termo inexistente',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(document.body.textContent).toContain('Nada encontrado');
    const dividir = [...document.querySelectorAll('[role="tab"]')].find(
      (tab) => tab.textContent === 'Dividir',
    ) as HTMLButtonElement;
    await act(async () => dividir.click());
    expect(dividir.getAttribute('aria-selected')).toBe('true');
  });
});

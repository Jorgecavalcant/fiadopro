/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDialog } from './AppDialog';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  document.body.innerHTML = '';
});

describe('AppDialog', () => {
  it('requires the exact event name before confirming deletion', () => {
    const onConfirm = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    act(() => root?.render(
      <AppDialog title="Excluir evento?" confirmText="Jantar da equipe" onConfirm={onConfirm} onCancel={() => undefined}>
        Confirme a exclusão.
      </AppDialog>,
    ));

    const button = document.querySelector<HTMLButtonElement>('.fp-btn-primary');
    const input = document.querySelector<HTMLInputElement>('input');
    expect(button?.disabled).toBe(true);
    act(() => {
      if (input) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, 'Jantar da equipe');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    expect(button?.disabled).toBe(false);
    act(() => button?.click());
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

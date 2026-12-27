/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SplitItemPriceInput, SplitItemNameInput, SplitItemQuantityInput } from './SplitItemFields';

let host: HTMLDivElement;
let root: Root;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(node));
  return host;
}

afterEach(() => {
  if (root) act(() => root.unmount());
  host?.remove();
});

describe('campos de item do rateio', () => {
  it('salva o nome ao sair do campo, não a cada tecla', () => {
    const onCommit = vi.fn();
    const view = mount(<SplitItemNameInput aria-label="Item" value="" onCommit={onCommit} />);
    const input = view.querySelector('input')!;
    act(() => {
      setNativeValue(input, 'Almoço');
    });
    expect(onCommit).not.toHaveBeenCalled();
    act(() => input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(onCommit).toHaveBeenCalledWith('Almoço');
  });

  it('mantém os dígitos digitados e confirma R$ 45,00 ao sair do campo', () => {
    const onCommit = vi.fn();
    const view = mount(<SplitItemPriceInput aria-label="Valor" value={0} onCommit={onCommit} />);
    const input = view.querySelector('input')!;
    act(() => {
      setNativeValue(input, '4500');
    });
    expect(onCommit).not.toHaveBeenCalled();
    act(() => input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(onCommit).toHaveBeenCalledWith(45);
  });

  it('salva quantidade vazia como zero ao sair do campo', () => {
    const onCommit = vi.fn();
    const view = mount(<SplitItemQuantityInput aria-label="Quantidade" value={1} onCommit={onCommit} />);
    const input = view.querySelector('input')!;
    act(() => setNativeValue(input, ''));
    expect(onCommit).not.toHaveBeenCalled();
    act(() => input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(onCommit).toHaveBeenCalledWith(0);
  });
});

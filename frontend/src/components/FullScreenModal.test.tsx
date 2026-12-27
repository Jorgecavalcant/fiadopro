/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import FullScreenModal from './FullScreenModal';

it('traps focus, closes with Escape and restores focus', () => {
  const trigger = document.createElement('button');
  document.body.appendChild(trigger);
  trigger.focus();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const close = vi.fn(() => root.render(null));
  act(() => root.render(<FullScreenModal onClose={close}><button>Primeiro</button><button>Último</button></FullScreenModal>));
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.classList.contains('fp-fullscreen-modal')).toBe(true);
  const buttons = dialog.querySelectorAll('button');
  expect(document.activeElement).toBe(buttons[0]);
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })));
  expect(document.activeElement).toBe(buttons[1]);
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })));
  expect(document.activeElement).toBe(buttons[0]);
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(close).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(trigger);
  act(() => root.unmount());
});
afterEach(() => { document.body.innerHTML = ''; });

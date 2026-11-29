/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import AppErrorBoundary from './AppErrorBoundary';

function BrokenChild(): never {
  throw new Error('render failed');
}

describe('AppErrorBoundary', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('shows a friendly recovery message when a child throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    act(() => root.render(<AppErrorBoundary><BrokenChild /></AppErrorBoundary>));

    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Algo deu errado ao abrir o Fiado Pro.');
    expect(container.textContent).toContain('Seus dados estão salvos no servidor.');
    expect(container.querySelector('button')?.textContent).toBe('Recarregar');

    act(() => root.unmount());
  });
});

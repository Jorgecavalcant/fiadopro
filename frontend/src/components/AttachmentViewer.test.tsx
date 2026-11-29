/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AttachmentViewer } from './AttachmentViewer';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('AttachmentViewer', () => {
  it('mostra imagem, download e botão de fechar com alvos acessíveis', async () => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host); const onClose = vi.fn();
    await act(async () => root.render(<AttachmentViewer attachment={{ data: 'data:image/png;base64,aGk=', mimeType: 'image/png', name: 'nota.png' }} onClose={onClose} />));
    expect(host.querySelector('img')?.getAttribute('src')).toContain('data:image/png');
    expect(host.querySelector('a[download="nota.png"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="Fechar anexo"]')).not.toBeNull();
    act(() => root.unmount());
  });

  it('abre PDF em blob URL e revoga ao desmontar', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-pdf');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<AttachmentViewer attachment={{ data: 'data:application/pdf;base64,aGk=', mimeType: 'application/pdf', name: 'nota.pdf' }} onClose={() => {}} />));
    expect(create).toHaveBeenCalledOnce();
    expect(host.querySelector('iframe')?.getAttribute('src')).toBe('blob:test-pdf');
    act(() => root.unmount());
    expect(revoke).toHaveBeenCalledWith('blob:test-pdf');
  });

  it('trava o foco, fecha com Escape e devolve o foco ao acionador', async () => {
    const trigger = document.createElement('button'); document.body.appendChild(trigger); trigger.focus();
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host); const onClose = vi.fn();
    await act(async () => root.render(<AttachmentViewer attachment={{ data: 'data:image/png;base64,aGk=', mimeType: 'image/png', name: 'nota.png' }} onClose={onClose} />));
    const close = host.querySelector<HTMLButtonElement>('button[aria-label="Fechar anexo"]')!;
    expect(document.activeElement).toBe(close);
    close.focus();
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })));
    expect(document.activeElement).toBe(host.querySelector('a[download]'));
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(onClose).toHaveBeenCalledOnce();
    act(() => root.unmount());
    expect(document.activeElement).toBe(trigger);
  });
});

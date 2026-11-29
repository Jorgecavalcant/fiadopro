/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmDialog } from './confirmDialog';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

function mockDialog() {
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (this: HTMLDialogElement) { this.open = true; });
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  });
}

describe('confirmDialog', () => {
  it('confirma com um diálogo acessível e texto literal', async () => {
    mockDialog();
    const pending = confirmDialog('<img src=x onerror=alert(1)>', 'Excluir');
    const dialog = document.querySelector('dialog')!;
    expect(dialog.getAttribute('aria-labelledby')).toBe('fp-confirm-title');
    expect(dialog.querySelector('#fp-confirm-title')?.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(dialog.querySelector('img')).toBeNull();
    (Array.from(dialog.querySelectorAll('button')).find((button) => button.textContent === 'Excluir')!).click();
    await expect(pending).resolves.toBe(true);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('cancela sem aprovar a ação', async () => {
    mockDialog();
    const pending = confirmDialog('Apagar registro?');
    document.querySelector<HTMLButtonElement>('dialog button')!.click();
    await expect(pending).resolves.toBe(false);
  });
});

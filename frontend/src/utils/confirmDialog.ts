/** Modal de confirmação acessível, usando <dialog> nativo e texto não interpretado como HTML. */
export function confirmDialog(message: string, confirmLabel = 'Confirmar'): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby', 'fp-confirm-title');
    dialog.className = 'fp-confirm-dialog';
    const content = document.createElement('div');
    content.className = 'fp-confirm-dialog__content';
    const title = document.createElement('p');
    title.id = 'fp-confirm-title';
    title.textContent = message;
    const actions = document.createElement('div');
    actions.className = 'fp-confirm-dialog__actions';
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.textContent = 'Cancelar';
    const accept = document.createElement('button');
    accept.type = 'button'; accept.textContent = confirmLabel;
    actions.append(cancel, accept); content.append(title, actions); dialog.append(content);
    let result = false;
    cancel.addEventListener('click', () => dialog.close());
    accept.addEventListener('click', () => { result = true; dialog.close(); });
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

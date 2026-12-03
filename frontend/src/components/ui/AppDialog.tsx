import { useRef, useState, type ReactNode } from 'react';
import { useDialogFocus } from '../../hooks/useDialogFocus';

export function AppDialog({
  title,
  children,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
  confirmText,
  confirmDisabled = false,
}: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  confirmDisabled?: boolean;
}) {
  const [typedText, setTypedText] = useState('');
  const dialogRef = useRef<HTMLElement>(null);
  useDialogFocus(dialogRef, onCancel);
  return (
    <div role="presentation" className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/50 p-4">
      <section ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="app-dialog-title" tabIndex={-1} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <h2 id="app-dialog-title" className="text-lg font-bold text-slate-900">{title}</h2>
        <div className="my-4 text-sm text-slate-700">{children}</div>
        {confirmText && <label className="mb-4 block text-sm font-medium text-slate-700">Digite <strong>{confirmText}</strong> para confirmar
          <input autoFocus value={typedText} onChange={(event) => setTypedText(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="fp-btn fp-btn-secondary" onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className="fp-btn fp-btn-primary" disabled={confirmDisabled || Boolean(confirmText && typedText !== confirmText)} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}

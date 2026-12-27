import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface FullScreenModalProps {
  children: React.ReactNode;
  onClose?: () => void;
  initialFocusRef?: React.RefObject<HTMLElement>;
  returnFocusRef?: React.RefObject<HTMLElement>;
  variant?: 'sheet' | 'form';
  label?: string;
}

const dialogs: { element: HTMLElement; close: () => boolean }[] = [];

export function closeTopFullscreenModal(): boolean {
  return dialogs.at(-1)?.close() ?? false;
}
const focusableSelector =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function FullScreenModal({
  children,
  onClose,
  initialFocusRef,
  returnFocusRef,
  variant,
  label,
}: FullScreenModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = returnFocusRef?.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const entry = {
      element: dialog,
      close: () => {
        if (!closeRef.current) return false;
        closeRef.current();
        return true;
      },
    };
    dialogs.push(entry);
    const shell = variant ? document.querySelector<HTMLElement>('.fp-shell') : null;
    const wasInert = shell?.inert;
    if (shell) shell.inert = true;
    const focusable = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (element) => !element.closest('[hidden], [inert], [aria-hidden="true"]'),
      );
    if (!dialog.contains(document.activeElement)) {
      (initialFocusRef?.current ?? focusable()[0] ?? dialog).focus();
    }
    const handleKey = (event: KeyboardEvent) => {
      if (dialogs.at(-1)?.element !== dialog) return;
      if (event.key === 'Escape' && closeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      } else if (event.key === 'Tab') {
        const items = focusable();
        const index = items.indexOf(document.activeElement as HTMLElement);
        if (!items.length) {
          event.preventDefault();
          dialog.focus();
        } else if (event.shiftKey && index <= 0) {
          event.preventDefault();
          items[items.length - 1].focus();
        } else if (!event.shiftKey && (index === items.length - 1 || index === -1)) {
          event.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      const index = dialogs.indexOf(entry);
      if (index !== -1) dialogs.splice(index, 1);
      if (shell) shell.inert = Boolean(wasInert);
      if (previous?.isConnected && !dialog.contains(previous)) previous.focus();
    };
  }, [initialFocusRef, returnFocusRef, variant]);

  const hasDialog =
    React.isValidElement<{ role?: string }>(children) && children.props.role === 'dialog';
  return createPortal(
    <div
      ref={ref}
      className={`fp-fullscreen-modal${variant ? ` fp-fullscreen-modal--${variant}` : ''}`}
      onClick={
        variant === 'sheet'
          ? (event) => {
              if (event.target === event.currentTarget) closeRef.current?.();
            }
          : undefined
      }
      role={hasDialog ? undefined : 'dialog'}
      aria-modal={hasDialog ? undefined : true}
      aria-label={hasDialog ? undefined : (label ?? 'Janela')}
      tabIndex={-1}
    >
      {children}
    </div>,
    document.body,
  );
}

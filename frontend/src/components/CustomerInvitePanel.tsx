import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Check, Copy, Link2, X } from 'lucide-react';
import type { Customer } from '../types';
import './CustomerInvite.css';

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';

function formatExpiration(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(value),
  );
}

export default function CustomerInvitePanel({
  customer,
  onClose,
}: {
  customer: Customer;
  onClose: () => void;
}) {
  const [link, setLink] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const closeButton = useRef<HTMLButtonElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const email = customer.email?.trim() ?? '';
  const maskedEmail = email
    ? `${email.slice(0, 1)}***@${email.split('@')[1]?.slice(0, 1) ?? ''}***`
    : '';

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    if (link) copyButton.current?.focus();
  }, [link]);

  function trapDialogFocus(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), a[href]',
      ),
    ];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  async function createInvite() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/customer-invites`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId: customer.id, recipientType: 'email' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'Não foi possível gerar o convite.');
      setLink(data.link);
      setExpiresAt(data.expiresAt);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o convite.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Não foi possível copiar. Selecione e copie o link pelo navegador.');
    }
  }

  return (
    <div
      className="fp-invite-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="fp-invite-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        onKeyDown={trapDialogFocus}
      >
        <button
          ref={closeButton}
          className="fp-invite-close"
          type="button"
          aria-label="Fechar convite"
          onClick={onClose}
        >
          <X size={20} />
        </button>
        {!link ? (
          <>
            <p className="fp-invite-crumb">Clientes / Convite</p>
            <h2 id="invite-title">Convide para o Fiado Pro</h2>
            <p className="fp-invite-lead">
              A pessoa poderá criar uma conta e acessar a relação compartilhada com você.
            </p>
            <div className="fp-invite-panel">
              <label className="fp-invite-field">
                <span>Quem está sendo convidado</span>
                <input value={customer.name} readOnly aria-label="Nome da pessoa convidada" />
              </label>
              <label className="fp-invite-field">
                <span>E-mail convidado</span>
                <input value={maskedEmail} readOnly aria-label="E-mail convidado mascarado" />
                <small>
                  O cadastro precisa usar o e-mail cadastrado, em uma conta Google verificada.
                </small>
              </label>
              <div className="fp-invite-validity">
                <strong>Validade do convite</strong>
                <span>7 dias após a criação</span>
              </div>
              <p className="fp-invite-callout">
                Uso único. Depois do cadastro, o vínculo será criado automaticamente. O Fiado Pro
                não envia mensagens: você copia o link e compartilha.
              </p>
              {!email && (
                <p className="fp-invite-error" role="alert">
                  Cadastre um e-mail para gerar o convite com confirmação de identidade.
                </p>
              )}
              {error && (
                <p className="fp-invite-error" role="alert">
                  {error}
                </p>
              )}
              <div className="fp-invite-actions">
                <button
                  className="fp-invite-primary"
                  type="button"
                  disabled={!email || busy}
                  onClick={() => void createInvite()}
                >
                  {busy ? 'Gerando…' : 'Gerar convite'}
                </button>
                <button className="fp-invite-secondary" type="button" onClick={onClose}>
                  Voltar ao cliente
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <p className="fp-invite-crumb">Clientes / Convite</p>
            <div className="fp-invite-success-icon">
              <Check size={22} />
            </div>
            <h2 id="invite-title">Convite pronto para compartilhar</h2>
            <p className="fp-invite-lead">{customer.name} poderá abrir o convite.</p>
            <div className="fp-invite-panel">
              <strong className="fp-invite-label">Link do convite</strong>
              <p className="fp-invite-masked">
                <Link2 size={17} />
                https://www.fiadopro.com.br/convite/••••••••••••
              </p>
              <button
                ref={copyButton}
                className="fp-invite-secondary fp-invite-copy"
                type="button"
                onClick={() => void copyLink()}
              >
                {copied ? <Check size={18} /> : <Copy size={18} />}{' '}
                {copied ? 'Link copiado' : 'Copiar link'}
              </button>
              <div className="fp-invite-badges">
                <span>Válido até {formatExpiration(expiresAt)}</span>
                <span>Uso único</span>
              </div>
              <p className="fp-invite-callout">
                O código completo fica protegido no link. Se expirar ou for usado, gere um novo
                convite. Compartilhe o link diretamente com a pessoa.
              </p>
              {error && (
                <p className="fp-invite-error" role="alert">
                  {error}
                </p>
              )}
              <button className="fp-invite-primary" type="button" onClick={onClose}>
                Concluir
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

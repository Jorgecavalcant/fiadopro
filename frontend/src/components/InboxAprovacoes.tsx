import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle, XCircle, Clock, RefreshCw, Paperclip } from 'lucide-react';
import {
  InboxItem,
  SentPendingItem,
  fetchInbox,
  fetchSentPending,
  approveTransaction,
  rejectTransaction,
  resendTransaction,
  markNotificationRead,
  fetchNotificationReads,
} from '../services/syncService';
import { EmptyState } from './ui/EmptyState';
import { AppDialog } from './ui/AppDialog';
import { showToast } from '../utils/toast';
import type { Language } from '../types';

interface InboxAprovacoesProps {
  formatCurrency: (v: number) => string;
  onChanged: () => void;
  language?: Language;
}

const copy = {
  'pt-BR': { title: 'Lembretes', lead: 'Aprovações e lançamentos enviados.', refresh: 'Atualizar', markAll: 'Marcar todas como vistas', loading: 'Carregando…', empty: 'Nenhum lembrete pendente.', emptyDescription: 'Novas aprovações e lançamentos enviados aparecem aqui.', approve: 'Para você aprovar', sent: 'Lançamentos que você criou', pending: 'Pendente', approveAction: 'Aprovar', reject: 'Recusar', markViewed: 'Marcar como vista', rejectTitle: 'Recusar lançamento?', saving: 'Salvando…', rejectReason: 'Motivo da recusa', rejectReasonPrompt: 'Informe o motivo da recusa.', refreshError: 'Não foi possível marcar como vista. Tente novamente.', allError: 'Alguns lembretes não puderam ser marcados como vistos. Tente novamente.', attachment: 'Comprovante anexado — confira antes de aprovar', due: 'vence', private: 'Lançamento registrado só para você', rejected: 'Lançamento recusado', waiting: 'Pendente de aprovação de', notRegistered: 'ainda não tem conta no Fiado Pro. Este lançamento vale só para você.', reason: 'Motivo da recusa:', resend: 'Reenviar lembrete', waitingResponse: 'Aguardando a resposta de' },
  en: { title: 'Reminders', lead: 'Approvals and sent transactions.', refresh: 'Refresh', markAll: 'Mark all as viewed', loading: 'Loading…', empty: 'No pending reminders.', emptyDescription: 'New approvals and sent transactions will appear here.', approve: 'For you to approve', sent: 'Transactions you created', pending: 'Pending', approveAction: 'Approve', reject: 'Reject', markViewed: 'Mark as viewed', rejectTitle: 'Reject transaction?', saving: 'Saving…', rejectReason: 'Reason for rejection', rejectReasonPrompt: 'Enter a reason for rejection.', refreshError: 'Could not mark as viewed. Try again.', allError: 'Some reminders could not be marked as viewed. Try again.', attachment: 'Attachment added — review it before approving', due: 'due', private: 'Transaction recorded only for you', rejected: 'Transaction rejected', waiting: 'Awaiting approval from', notRegistered: 'does not have a Fiado Pro account yet. This transaction is only for you.', reason: 'Reason for rejection:', resend: 'Resend reminder', waitingResponse: 'Waiting for a response from' },
} as const;

export function reminderTypeLabel(type: string, language: 'pt-BR' | 'en' = 'pt-BR'): string {
  const labels: Record<string, { 'pt-BR': string; en: string }> = {
    DEBT: { 'pt-BR': 'Despesa', en: 'Expense' },
    PAYMENT: { 'pt-BR': 'Pagamento', en: 'Payment' },
    REFUND: { 'pt-BR': 'Devolução', en: 'Refund' },
    ABATIMENTO: { 'pt-BR': 'Abatimento', en: 'Adjustment' },
  };
  return labels[type]?.[language] ?? type;
}

export function reminderDate(value: number | string, language: Language): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'pt-BR', {
    timeZone: 'America/Sao_Paulo', month: '2-digit', day: '2-digit', year: 'numeric',
  }).format(date);
}

/**
 * Lançamentos PENDING contra MIM (sou o usuário vinculado do cliente).
 * Ex.: Jorge lançou uma despesa para o Dyllan — aparece aqui para o
 * Dyllan aprovar ou recusar.
 */
export default function InboxAprovacoes({
  formatCurrency,
  onChanged,
  language = 'pt-BR',
}: InboxAprovacoesProps) {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [sent, setSent] = useState<SentPendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const t = copy[language];

  const reload = useCallback(async () => {
    setLoading(true);
    const [incoming, outgoing, savedReads] = await Promise.all([
      fetchInbox(),
      fetchSentPending(),
      fetchNotificationReads(),
    ]);
    setItems(incoming);
    setReadIds(
      new Set([
        ...savedReads,
        ...incoming.filter((item) => item.is_read).map((item) => item.id),
        ...outgoing.filter((item) => item.is_read).map((item) => item.id),
      ]),
    );
    setSent(outgoing);
    setLoading(false);
  }, []);

  const markViewed = async (id: string) => {
    if (!(await markNotificationRead(id))) {
      showToast(t.refreshError);
      return;
    }
    setReadIds((current) => new Set([...current, id]));
    onChanged();
  };

  useEffect(() => {
    void reload();
  }, [reload]);

  const decide = async (id: string, approve: boolean, note?: string) => {
    setBusyId(id);
    const ok = approve ? await approveTransaction(id) : await rejectTransaction(id, note);
    setBusyId(null);
    setRejectingId(null);
    setRejectNote('');
    if (ok) {
      setItems((prev) => prev.filter((i) => i.id !== id));
      setSent((prev) => prev.filter((i) => i.id !== id));
      onChanged();
    }
  };

  const markAllViewed = async () => {
    const unread = [
      ...items,
      ...sent.filter((item) => item.status === 'PENDING' && item.linked),
    ].filter((item) => !readIds.has(item.id));
    const results = await Promise.all(
      unread.map(async (item) => [item.id, await markNotificationRead(item.id)] as const),
    );
    const succeeded = results.filter(([, ok]) => ok).map(([id]) => id);
    setReadIds((current) => new Set([...current, ...succeeded]));
    if (succeeded.length !== unread.length)
      showToast(t.allError);
    if (succeeded.length) onChanged();
  };

  return (
    <div className="fp-reminders">
      <header className="fp-view-intro">
        <div>
          <h1 className="fp-view-title">{t.title}</h1>
          <p className="fp-view-lead">{t.lead}</p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          title={t.refresh}
          aria-label={t.refresh}
        >
          <RefreshCw size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </header>
      <button
        type="button"
        onClick={() => void markAllViewed()}
        className="fp-btn fp-btn-secondary fp-btn-block fp-reminders-mark"
      >
        {t.markAll}
      </button>

      {loading && <p className="text-slate-500 text-sm">{t.loading}</p>}

      {!loading && items.length === 0 && sent.length === 0 && (
        <EmptyState
          icon={Clock}
          text={t.empty}
          description={t.emptyDescription}
        />
      )}

      {items.length > 0 && (
        <section aria-labelledby="reminders-incoming-title">
          <h2 id="reminders-incoming-title" className="fp-section-title">
            {t.approve}
          </h2>
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.id} className="fp-card p-4">
                <div className="fp-reminder-title">
                  <h3>
                    {`${reminderTypeLabel(item.type, language)} ${language === 'en' ? 'from' : 'por'} ${item.counterpart_name}`}
                  </h3>
                  <span className="fp-status-pill pending">{t.pending}</span>
                </div>
                <div className="fp-reminder-meta">
                  <span>
                    {reminderDate(item.occurred_at, language)}
                    {item.due_date ? ` · ${t.due} ${reminderDate(item.due_date, language)}` : ''}
                  </span>
                  <strong>{formatCurrency(Number(item.amount))}</strong>
                </div>
                {item.description && <p className="fp-reminder-description">{item.description}</p>}
                {item.attachment && (
                  <p className="text-sm mt-2 flex items-center gap-1">
                    <Paperclip size={14} aria-hidden="true" /> {t.attachment}
                  </p>
                )}

                {rejectingId === item.id ? (
                  <AppDialog
                    title={t.rejectTitle}
                    confirmLabel={busyId === item.id ? t.saving : t.reject}
                    onConfirm={() => {
                      if (!rejectNote.trim()) {
                        showToast(t.rejectReasonPrompt);
                        return;
                      }
                      void decide(item.id, false, rejectNote);
                    }}
                    onCancel={() => {
                      setRejectingId(null);
                      setRejectNote('');
                    }}
                  >
                    <label className="block">
                      <span>{t.rejectReason}</span>
                      <textarea
                        autoFocus
                        value={rejectNote}
                        onChange={(event) => setRejectNote(event.target.value)}
                        maxLength={500}
                        aria-required="true"
                        rows={3}
                        className="fp-input mt-2 w-full"
                      />
                    </label>
                  </AppDialog>
                ) : (
                  <div className="flex gap-2 mt-3">
                    <button
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, true)}
                      className="fp-btn fp-btn-primary fp-reminders-approve min-h-11 flex-1 gap-2 disabled:opacity-50"
                    >
                      <CheckCircle size={16} /> {t.approveAction}
                    </button>
                    <button
                      disabled={busyId === item.id}
                      onClick={() => setRejectingId(item.id)}
                      className="fp-btn fp-btn-secondary min-h-11 flex-1 gap-2 disabled:opacity-50"
                    >
                      <XCircle size={16} /> {t.reject}
                    </button>
                  </div>
                )}
                {!readIds.has(item.id) ? (
                  <button
                    type="button"
                    onClick={() => void markViewed(item.id)}
                    className="mt-2 min-h-11 text-sm text-[color:var(--fp-navy)]"
                  >
                    {t.markViewed}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      )}

      {sent.length > 0 && (
        <section aria-labelledby="reminders-sent-title" className="mt-5">
          <h2 id="reminders-sent-title" className="fp-section-title">
            {t.sent}
          </h2>
          <div className="space-y-3">
            {sent.map((item) => (
              <article key={item.id} className="fp-card p-4">
                <p className="font-semibold text-[color:var(--fp-text)]">
                  {!item.linked
                    ? t.private
                    : item.status === 'REJECTED'
                      ? t.rejected
                      : `${t.waiting} ${item.counterpart_name}`}{' '}
                  · {reminderTypeLabel(item.type, language)}
                </p>
                {!readIds.has(item.id) ? (
                  <button
                    type="button"
                    onClick={() => void markViewed(item.id)}
                    className="mt-2 min-h-11 text-sm text-[color:var(--fp-navy)]"
                  >
                    {t.markViewed}
                  </button>
                ) : null}
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {formatCurrency(Number(item.amount))}
                </p>
                {item.description && (
                  <p className="mt-1 text-sm text-slate-600">{item.description}</p>
                )}
                <p className="mt-1 text-xs text-slate-500">{reminderDate(item.occurred_at, language)}</p>
                {!item.linked ? (
                  <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    {item.counterpart_name} {t.notRegistered}
                  </p>
                ) : item.status === 'REJECTED' ? (
                  <>
                    {item.rejection_reason && (
                      <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">
                        {t.reason} {item.rejection_reason}
                      </p>
                    )}
                    <button
                      type="button"
                      className="fp-btn fp-btn-secondary mt-3 min-h-11"
                      onClick={async () => {
                        if (await resendTransaction(item.id)) {
                          setSent((prev) =>
                            prev.map((entry) =>
                              entry.id === item.id ? { ...entry, status: 'PENDING' } : entry,
                            ),
                          );
                          onChanged();
                        }
                      }}
                    >
                      {t.resend}
                    </button>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-slate-600">
                    {t.waitingResponse} {item.counterpart_name}.
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

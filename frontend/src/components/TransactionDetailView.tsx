import { useEffect, useState } from 'react';
import { ArrowLeft, Pencil, XCircle } from 'lucide-react';
import type { Customer, Transaction, User } from '../types';
import { fetchTransactionHistory, type TransactionHistoryEvent } from '../services/syncService';
import { formatBrDateTime } from '../utils/formatBr';
import './TransactionDetailView.css';

const labels: Record<Transaction['type'], string> = {
  DEBT: 'Me devem',
  PAYMENT: 'Recebi',
  REFUND: 'Devolução',
  ABATIMENTO: 'Dinheiro a devolver',
};

const eventCopy: Record<TransactionHistoryEvent['type'], string> = {
  CREATED: 'Lançamento criado',
  APPROVED: 'Lançamento confirmado',
  REJECTED: 'Lançamento recusado',
  RESENT: 'Lançamento reenviado',
  CANCELLED: 'Lançamento cancelado',
};

function shortDate(value: string | number | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('pt-BR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'America/Sao_Paulo',
      }).format(date);
}

function statusCopy(status: Transaction['status']) {
  if (status === 'PENDING') return { label: 'Pendente', tone: 'pending' };
  if (status === 'CONFIRMED') return { label: 'Confirmado', tone: 'confirmed' };
  if (status === 'REJECTED') return { label: 'Recusado', tone: 'rejected' };
  return { label: 'Cancelado', tone: 'cancelled' };
}

export default function TransactionDetailView({
  transaction,
  customer,
  user,
  formatCurrency,
  onBack,
  onEdit,
  onCancel,
  canCancel,
  onReceive,
}: {
  transaction: Transaction;
  customer: Customer | undefined;
  user: User | null;
  formatCurrency: (amount: number) => string;
  onBack: () => void;
  onEdit: () => void;
  onCancel: () => Promise<void>;
  canCancel: boolean;
  onReceive?: () => void;
}) {
  const [history, setHistory] = useState<TransactionHistoryEvent[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchTransactionHistory(transaction.id).then((events) => {
      if (active) {
        setHistory(events);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [transaction.id, transaction.status]);

  const state = statusCopy(transaction.status);
  const ordered = [...(history ?? [])].sort((a, b) => {
    const time = new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
    return time || a.id.localeCompare(b.id);
  });
  const creation = ordered.find((event) => event.type === 'CREATED');
  const editable = transaction.ownerUserId === user?.id && transaction.status !== 'CANCELLED';

  return (
    <article className="fp-transaction-detail">
      <button type="button" className="fp-transaction-back" onClick={onBack}>
        <ArrowLeft size={18} strokeWidth={1.5} aria-hidden="true" />{' '}
        {customer?.name ?? 'Lançamentos'}
      </button>
      <header className="fp-transaction-heading">
        <div>
          <h1 className="fp-view-title">Detalhe do lançamento</h1>
          <p className="fp-view-lead">{customer?.name ?? 'Cliente'}</p>
        </div>
      </header>

      <div className="fp-transaction-grid">
        <section className="fp-transaction-panel" aria-labelledby="transaction-summary-title">
          <div className="fp-transaction-panel-head">
            <h2 id="transaction-summary-title">{labels[transaction.type]}</h2>
            <span className={`fp-transaction-state ${state.tone}`}>{state.label}</span>
          </div>
          <p className="fp-transaction-amount">{formatCurrency(transaction.amount)}</p>
          {onReceive && <button type="button" className="fp-btn fp-btn-primary" onClick={onReceive}>Registrar pagamento</button>}
          <dl className="fp-transaction-fields">
            <div>
              <dt>Descrição</dt>
              <dd>{transaction.description || '—'}</dd>
            </div>
            <div>
              <dt>Data do lançamento</dt>
              <dd>{shortDate(transaction.timestamp)}</dd>
            </div>
            <div>
              <dt>Vencimento</dt>
              <dd>{transaction.dueDate ? shortDate(transaction.dueDate) : 'Sem vencimento'}</dd>
            </div>
            <div>
              <dt>Criado por</dt>
              <dd>
                {creation
                  ? creation.actor.id === user?.id
                    ? 'Você'
                    : creation.actor.displayName
                  : 'Registro não disponível'}
              </dd>
            </div>
            <div>
              <dt>Cliente</dt>
              <dd>{customer?.name ?? '—'}</dd>
            </div>
          </dl>
          {editable || (transaction.status === 'PENDING' && canCancel) ? (
            <div className="fp-transaction-actions">
              {editable && transaction.status !== 'CONFIRMED' ? (
                <button type="button" className="fp-btn fp-btn-secondary" onClick={onEdit}>
                  <Pencil size={16} /> Editar lançamento
                </button>
              ) : null}
              {transaction.status === 'PENDING' && canCancel ? (
                <button
                  type="button"
                  className="fp-btn fp-btn-danger"
                  onClick={() => void onCancel()}
                >
                  <XCircle size={16} /> Cancelar lançamento
                </button>
              ) : null}
            </div>
          ) : null}
        </section>

        <section
          className="fp-transaction-panel fp-transaction-history"
          aria-labelledby="transaction-history-title"
        >
          <h2 id="transaction-history-title">Histórico de aprovação</h2>
          <p className="fp-transaction-history-intro">Acompanhe as etapas deste lançamento.</p>
          {loading ? (
            <p className="fp-transaction-history-message" role="status">
              Carregando histórico…
            </p>
          ) : null}
          {!loading && history === null ? (
            <p className="fp-transaction-history-message" role="status">
              Não foi possível carregar o histórico. Verifique sua conexão e tente novamente.
            </p>
          ) : null}
          {!loading && history?.length === 0 ? (
            <p className="fp-transaction-history-message">
              O histórico deste lançamento não está disponível.
            </p>
          ) : null}
          {!loading && ordered.length > 0 ? (
            <ol className="fp-transaction-timeline">
              {ordered.map((event) => {
                const actor =
                  event.actor.id === user?.id ? 'Você' : event.actor.displayName || 'Usuário';
                const tone =
                  event.type === 'APPROVED'
                    ? 'confirmed'
                    : event.type === 'REJECTED'
                      ? 'rejected'
                      : 'created';
                return (
                  <li className={`fp-transaction-event ${tone}`} key={event.id}>
                    <strong>
                      {eventCopy[event.type]}
                      {event.type === 'CREATED' ? ` ${actor}` : ` por ${actor}`}
                    </strong>
                    <time dateTime={event.occurredAt}>{formatBrDateTime(event.occurredAt)}</time>
                    {event.type === 'REJECTED' ? (
                      <p className="fp-transaction-note">
                        <b>Motivo:</b> {event.note?.trim() || 'Motivo não informado'}
                      </p>
                    ) : null}
                    {event.type === 'APPROVED' && event.note?.trim() ? (
                      <p className="fp-transaction-note">
                        <b>Observação:</b> {event.note}
                      </p>
                    ) : null}
                  </li>
                );
              })}
              {transaction.status === 'PENDING' ? (
                <li className="fp-transaction-event awaiting">
                  <strong>Aguardando aprovação</strong>
                  <span>A outra parte ainda não respondeu.</span>
                </li>
              ) : null}
            </ol>
          ) : null}
        </section>
      </div>
    </article>
  );
}

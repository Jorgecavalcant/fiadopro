import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { adminDownload, adminFetch } from './adminApi';
import { adminStatusLabel, adminTypeLabel } from './adminLabels';

type Transaction = {
  id: string | number;
  owner_name?: string | null;
  customer_name?: string | null;
  linked_user_name?: string | null;
  plan?: 'ADMIN' | 'ENTERPRISE' | 'PRO' | 'FREE' | string | null;
  type?: string | null;
  status?: string | null;
  amount?: number | string | null;
  created_at?: string | null;
  dono?: string | null;
  cliente?: string | null;
  tipo?: string | null;
  valor?: number | string | null;
  data?: string | null;
};

type TransactionsResponse = {
  success: boolean;
  transactions: Transaction[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function formatAmount(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';

  const amount = Number(value);
  return Number.isFinite(amount) ? currencyFormatter.format(amount) : '—';
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('pt-BR');
}

export function AdminTransactionsTab() {
  const [page, setPage] = useState(1);
  const [ownerId, setOwnerId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [owners, setOwners] = useState<{ id: string; full_name: string | null }[]>([]);
  const [ownerSearch, setOwnerSearch] = useState('');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [meta, setMeta] = useState<TransactionsResponse['meta']>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void adminFetch<{ owners: { id: string; name: string | null }[] }>(
      `/transaction-owners?search=${encodeURIComponent(ownerSearch)}`,
    )
      .then((response) =>
        setOwners(
          (response.owners ?? []).map((owner) => ({ id: owner.id, full_name: owner.name })),
        ),
      )
      .catch(() => setOwners([]));
  }, [ownerSearch]);

  const filterParams = new URLSearchParams();
  if (ownerId) filterParams.set('ownerId', ownerId);
  if (from) filterParams.set('from', from);
  if (to) filterParams.set('to', to);

  useEffect(() => {
    let cancelled = false;

    async function loadTransactions() {
      setLoading(true);
      setError('');

      try {
        const response = await adminFetch<TransactionsResponse>(
          `/transactions?page=${page}&limit=20&${filterParams.toString()}`,
        );

        if (cancelled) return;

        if (!response.success) {
          throw new Error('Não foi possível carregar as transações.');
        }

        setTransactions(response.transactions ?? []);
        setMeta(
          response.meta ?? {
            total: 0,
            page,
            limit: 20,
            totalPages: 0,
          },
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Não foi possível carregar as transações.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadTransactions();

    return () => {
      cancelled = true;
    };
  }, [page, ownerId, from, to]);

  const totalPages = meta.totalPages || 0;

  return (
    <section className="fp-card">
      <div className="fp-card-header">
        <h2>Atividade recente</h2>
        <span>{meta.total} transações</span>
      </div>

      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', marginBottom: 16 }}
      >
        <label>
          Dono
          <input
            value={ownerSearch}
            onChange={(event) => setOwnerSearch(event.target.value)}
            placeholder="Buscar dono"
            style={{ display: 'block', minHeight: 44, minWidth: 180 }}
          />
          <select
            aria-label="Filtrar por dono"
            value={ownerId}
            onChange={(event) => {
              setOwnerId(event.target.value);
              setPage(1);
            }}
            style={{ display: 'block', minHeight: 44, minWidth: 180 }}
          >
            <option value="">Todos</option>
            {owners.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.full_name || 'Sem nome'}
              </option>
            ))}
          </select>
        </label>
        <label>
          De
          <input
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
            style={{ display: 'block', minHeight: 44 }}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
            style={{ display: 'block', minHeight: 44 }}
          />
        </label>
        <button
          type="button"
          className="fp-btn"
          onClick={async () => {
            try {
              const blob = await adminDownload(
                `/transactions/export.csv?${filterParams.toString()}`,
              );
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = 'lancamentos.csv';
              link.click();
              URL.revokeObjectURL(url);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Não foi possível exportar.');
            }
          }}
        >
          Exportar CSV
        </button>
      </div>

      {error && (
        <div className="fp-error" role="alert">
          {error}
        </div>
      )}

      <div className="fp-table-container">
        <table className="fp-table">
          <thead>
            <tr>
              <th>Dono</th>
              <th>Cliente</th>
              <th>Plano</th>
              <th>Tipo</th>
              <th>Status</th>
              <th>Valor</th>
              <th>Data</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="fp-table-loading">
                  <Loader2 size={18} className="fp-spinner" aria-hidden="true" />
                  <span>Carregando transações...</span>
                </td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="fp-table-empty">
                  Nenhuma transação encontrada.
                </td>
              </tr>
            ) : (
              transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{transaction.dono || transaction.owner_name || '—'}</td>
                  <td>{transaction.cliente || transaction.customer_name || '—'}</td>
                  <td>{transaction.plan || 'FREE'}</td>
                  <td>{adminTypeLabel(transaction.tipo || transaction.type)}</td>
                  <td>{adminStatusLabel(transaction.status)}</td>
                  <td>{formatAmount(transaction.valor ?? transaction.amount)}</td>
                  <td>{formatDate(transaction.data || transaction.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <section className="fp-admin-transactions-mobile" aria-label="Lançamentos recentes">
        {loading && <p className="fp-admin-empty">Carregando lançamentos...</p>}
        {!loading &&
          transactions.map((transaction) => {
            const statusCode = (transaction.status || '').toUpperCase();
            const statusTone =
              statusCode === 'CONFIRMED' || statusCode === 'SETTLED'
                ? 'is-success'
                : statusCode === 'REJECTED' ||
                    statusCode === 'CANCELLED' ||
                    statusCode === 'CANCELED'
                  ? 'is-danger'
                  : 'is-warning';
            return (
              <article className="fp-admin-transaction" key={transaction.id}>
                <div className="fp-admin-transaction-heading">
                  <strong>{adminTypeLabel(transaction.tipo || transaction.type)}</strong>
                  <strong>{formatAmount(transaction.valor ?? transaction.amount)}</strong>
                </div>
                <p>
                  {transaction.cliente ||
                    transaction.customer_name ||
                    transaction.dono ||
                    transaction.owner_name ||
                    'Conta não informada'}
                </p>
                <p>Plano: {transaction.plan || 'FREE'}</p>
                <div className="fp-admin-transaction-meta">
                  <span className={`fp-admin-status ${statusTone}`}>
                    {adminStatusLabel(transaction.status)}
                  </span>
                  <time>{formatDate(transaction.data || transaction.created_at)}</time>
                </div>
              </article>
            );
          })}
        {!loading && transactions.length === 0 && (
          <p className="fp-admin-empty">Nenhuma transação encontrada.</p>
        )}
      </section>

      <div className="fp-pagination">
        <button
          type="button"
          className="fp-button fp-button-secondary"
          onClick={() => setPage((current) => Math.max(1, current - 1))}
          disabled={loading || page <= 1}
        >
          Anterior
        </button>
        <span>
          Página {meta.page || page} de {totalPages}
        </span>
        <button
          type="button"
          className="fp-button fp-button-secondary"
          onClick={() => setPage((current) => current + 1)}
          disabled={loading || totalPages === 0 || page >= totalPages}
        >
          Próxima
        </button>
      </div>
    </section>
  );
}

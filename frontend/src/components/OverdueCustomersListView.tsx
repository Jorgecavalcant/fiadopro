import { CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { BalanceSummary } from './ui/BalanceSummary';
import { Initials } from './ui/Initials';
import { SearchField } from './ui/SearchField';
import { matchesCustomerSearch } from '../utils/customerSearch';
import { formatDueDate } from '../utils/overdue';

export type OverdueCustomerRow = {
  id: string;
  name: string;
  phone?: string;
  balance: number;
  count: number;
  transactions: Array<{
    id: string;
    description: string;
    amount: number;
    dueDate?: number;
    daysOverdue: number;
  }>;
};

export function OverdueCustomersListView({
  rows,
  formatCurrency,
  navigateToCustomer,
  navigateToTransaction,
  total,
}: {
  rows: OverdueCustomerRow[];
  formatCurrency: (value: number) => string;
  navigateToCustomer: (id: string) => void;
  navigateToTransaction: (customerId: string, transactionId: string) => void;
  total: number;
}) {
  const [query, setQuery] = useState('');
  const visible = rows.filter((row) => matchesCustomerSearch(row, query));
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return (
    <section className="fp-balance-list" aria-labelledby="overdue-title">
      <header>
        <h1 id="overdue-title" className="fp-view-title">
          Em atraso
        </h1>
        <p className="fp-view-lead">Fiados que passaram do vencimento.</p>
      </header>
      <BalanceSummary label="Total em atraso" amount={formatCurrency(total)} tone="debt">
        {rows.length} {rows.length === 1 ? 'cliente em atraso' : 'clientes em atraso'}
      </BalanceSummary>
      <SearchField label="Buscar cliente" value={query} onChange={setQuery} />
      <div className="fp-overdue-list">
        {visible.length === 0 ? (
          <div className="fp-overdue-empty">
            <CheckCircle2 size={28} />
            <h3>{rows.length ? 'Nenhum cliente encontrado' : 'Ninguém em atraso'}</h3>
            <p>Quando houver lançamentos vencidos em aberto, eles aparecerão aqui.</p>
          </div>
        ) : (
          visible.map((row) => {
            const expanded = expandedId === row.id;
            return (
              <article className="fp-overdue-customer" key={row.id}>
                <button
                  type="button"
                  className="fp-overdue-customer-button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedId(expanded ? null : row.id)}
                >
                  <Initials name={row.name} />
                  <span className="fp-overdue-customer-main">
                    <strong>{row.name}</strong>
                    <span>
                      {row.count} {row.count === 1 ? 'lançamento' : 'lançamentos'}
                    </span>
                  </span>
                  <strong className="fp-overdue-customer-amount">
                    {formatCurrency(row.balance)}
                  </strong>
                  {expanded ? (
                    <ChevronDown aria-hidden="true" />
                  ) : (
                    <ChevronRight aria-hidden="true" />
                  )}
                </button>
                {expanded && (
                  <div className="fp-overdue-transactions">
                    {row.transactions.map((transaction) => (
                      <button
                        type="button"
                        className="fp-overdue-transaction"
                        key={transaction.id}
                        onClick={() => navigateToTransaction(row.id, transaction.id)}
                      >
                        <span className="fp-overdue-transaction-copy">
                          <strong>{transaction.description || 'Lançamento'}</strong>
                          <span>
                            Venceu em {formatDueDate(transaction.dueDate)} ·{' '}
                            {transaction.daysOverdue}{' '}
                            {transaction.daysOverdue === 1 ? 'dia' : 'dias'} de atraso
                          </span>
                        </span>
                        <strong>{formatCurrency(transaction.amount)}</strong>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="fp-overdue-open-customer"
                      onClick={() => navigateToCustomer(row.id)}
                    >
                      Abrir cliente
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

export default OverdueCustomersListView;

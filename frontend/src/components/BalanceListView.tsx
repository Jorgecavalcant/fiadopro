import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { matchesCustomerSearch } from '../utils/customerSearch';
import { BalanceSummary } from './ui/BalanceSummary';
import { EmptyState } from './ui/EmptyState';
import { ListRow } from './ui/ListRow';
import { SearchField } from './ui/SearchField';

export function BalanceListView({
  title,
  description,
  summaryLabel,
  total,
  tone,
  icon,
  rows,
  emptyText,
  formatCurrency,
  onOpen,
}: {
  title: string;
  description: string;
  summaryLabel: string;
  total: number;
  tone?: 'debt' | 'paid';
  icon?: LucideIcon;
  rows: { id: string; name: string; phone?: string; amount: number; subtitle?: string }[];
  emptyText: string;
  formatCurrency: (value: number) => string;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const visible = rows.filter((row) => matchesCustomerSearch(row, query));

  return (
    <section className="fp-balance-list">
      <header>
        <h1 className="fp-view-title">{title}</h1>
        <p className="fp-view-lead">{description}</p>
      </header>
      <BalanceSummary label={summaryLabel} amount={formatCurrency(total)} tone={tone} />
      <SearchField label="Buscar cliente" value={query} onChange={setQuery} />
      {visible.length ? (
        <div className="fp-list">
          {visible.map((row) => (
            <ListRow
              key={row.id}
              icon={icon}
              initials={!icon}
              title={row.name}
              subtitle={row.subtitle}
              amount={formatCurrency(row.amount)}
              amountTone={tone === 'debt' ? 'debt' : undefined}
              onClick={() => onOpen(row.id)}
            />
          ))}
        </div>
      ) : (
        <EmptyState text={rows.length ? 'Nenhum cliente encontrado' : emptyText} />
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Minus,
  ReceiptText,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { Customer, Transaction } from '../types';
import { formatBrDate, formatBrDateTime } from '../utils/formatBr';
import {
  periodRange,
  periodToReceive,
  sumConfirmed,
  type PeriodPreset,
} from '../utils/ledgerPeriod';
import BrDateField from './BrDateField';
import { BalanceSummary } from './ui/BalanceSummary';
import { Chip } from './ui/Chip';
import { EmptyState } from './ui/EmptyState';
import { IconCircle } from './ui/IconCircle';
import { SearchField } from './ui/SearchField';
import { Notice } from './ui/Notice';
import { exportPdf } from '../utils/pdfExport';

const PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: '7', label: '7 dias' },
  { id: '30', label: '30 dias' },
  { id: 'month', label: 'Este mês' },
  { id: 'lastMonth', label: 'Mês passado' },
  { id: 'custom', label: 'Personalizado' },
];

const TYPES = [
  { id: 'ALL', label: 'Todos' },
  { id: 'DEBT', label: 'Dívidas' },
  { id: 'PAYMENT', label: 'Pagamentos' },
  { id: 'REFUND', label: 'Devoluções' },
  { id: 'ABATIMENTO', label: 'Abatimentos' },
] as const;

function typeIcon(type: string): LucideIcon {
  if (type === 'PAYMENT') return ArrowDownLeft;
  if (type === 'REFUND') return Undo2;
  if (type === 'ABATIMENTO') return Minus;
  return ArrowUpRight;
}

function amountColor(type: string): string {
  if (type === 'PAYMENT') return 'var(--fp-received)';
  if (type === 'DEBT') return 'var(--fp-debt)';
  if (type === 'ABATIMENTO') return 'var(--fp-in)';
  return 'var(--fp-danger)';
}

export function StatementView({
  title = 'Extrato',
  transactions,
  customers,
  formatCurrency,
}: {
  title?: string;
  transactions: Transaction[];
  customers: Customer[];
  formatCurrency: (value: number) => string;
}) {
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [typeFilter, setTypeFilter] = useState<(typeof TYPES)[number]['id']>('ALL');
  const [query, setQuery] = useState('');
  const [printNotice, setPrintNotice] = useState('');

  const names = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer.name])),
    [customers],
  );
  const range = periodRange(preset, Date.now(), { from: fromDate, to: toDate });
  const inPeriod = transactions.filter(
    (tx) =>
      tx.status === 'CONFIRMED' &&
      !tx.deletedAt &&
      tx.timestamp >= range.from &&
      tx.timestamp <= range.to,
  );
  const sums = sumConfirmed(inPeriod);
  const toReceive = periodToReceive(sums);
  const needle = query.trim().toLowerCase();
  const visible = inPeriod
    .filter((tx) => (typeFilter === 'ALL' ? true : tx.type === typeFilter))
    .filter((tx) => {
      if (!needle) return true;
      return (names.get(tx.customerId) ?? '').toLowerCase().includes(needle);
    })
    .sort((a, b) => b.timestamp - a.timestamp);

  const groups = new Map<string, Transaction[]>();
  for (const tx of visible) {
    const key = formatBrDate(tx.timestamp);
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const cards = [
    { label: 'Me devem', value: sums.debt, tone: 'debt' as const },
    { label: 'Recebi', value: sums.payment, tone: 'paid' as const },
    { label: 'Devolvido', value: sums.refund },
    { label: 'Abatido', value: sums.abatement },
  ];
  const outstanding = { label: 'Falta receber no período', value: toReceive };

  const downloadPdf = async () => {
    const periodLabel = `${formatBrDate(range.from)} a ${formatBrDate(range.to)}`;
    try {
      await exportPdf('Extrato geral', [
        { lines: [`Período: ${periodLabel}`, ...[...cards, outstanding].map((card) => `${card.label}: ${formatCurrency(card.value)}`)] },
        { table: { headers: ['Data', 'Cliente', 'Tipo', 'Descrição', 'Valor'], rows: visible.map((tx) => [formatBrDateTime(tx.timestamp), names.get(tx.customerId) ?? 'Cliente', ({ DEBT: 'Dívida', PAYMENT: 'Pagamento', REFUND: 'Devolução', ABATIMENTO: 'Abatimento' } as Record<string, string>)[tx.type] ?? tx.type, tx.description || 'Lançamento', formatCurrency(tx.amount)]) } },
      ]);
    } catch {
      setPrintNotice('Não foi possível preparar ou compartilhar o PDF neste aparelho. Tente novamente.');
    }
  };

  const printButton = (
      <button
      type="button"
      className="fp-btn fp-btn-secondary fp-statement-pdf"
      onClick={downloadPdf}
    >
      <Download size={16} strokeWidth={1.5} aria-hidden="true" /> Baixar PDF
    </button>
  );

  return (
    <div className="fp-statement">
      <header className="fp-view-intro">
        <h1 className="fp-view-title">{title}</h1>
        <p className="fp-view-lead">Movimentações de todos os clientes.</p>
      </header>
      <div className="fp-filter-tabs fp-statement-period" role="group" aria-label="Período">
        {PRESETS.map((item) => (
          <Chip
            key={item.id}
            label={item.label}
            selected={preset === item.id}
            onClick={() => setPreset(item.id)}
          />
        ))}
      </div>
      {preset === 'custom' && (
        <div className="fp-statement-dates">
          <BrDateField value={fromDate} onChange={setFromDate} ariaLabel="Data inicial" />
          <BrDateField value={toDate} onChange={setToDate} ariaLabel="Data final" />
        </div>
      )}
      <p className="fp-view-lead">Totais de todo o período selecionado; busca e tipo filtram apenas a lista.</p>
      <BalanceSummary label={outstanding.label} amount={formatCurrency(outstanding.value)}>
        O que foi lançado e ainda está em aberto.
      </BalanceSummary>
      <div className="fp-statement-totals">
        {cards.map((card) => (
          <div key={card.label}>
            <p>{card.label}</p>
            <strong className={card.tone === 'paid' ? 'fp-received-accent' : undefined}>
              {formatCurrency(card.value)}
            </strong>
          </div>
        ))}
      </div>
      <div className="fp-filter-tabs" role="group" aria-label="Tipo de lançamento">
        {TYPES.map((item) => (
          <Chip
            key={item.id}
            label={item.label}
            selected={typeFilter === item.id}
            onClick={() => setTypeFilter(item.id)}
          />
        ))}
      </div>
      <SearchField value={query} onChange={setQuery} label="Buscar cliente" />
      {printNotice && (
        <Notice title="Impressão indisponível" role="status">
          {printNotice}
        </Notice>
      )}
      {visible.length === 0 ? (
        <div>
          {printButton}
          <EmptyState
            text="Nenhuma movimentação neste período"
            description="Experimente escolher outras datas ou mudar os filtros."
            icon={ReceiptText}
          />
        </div>
      ) : (
        [...groups.entries()].map(([day, list], index) => (
          <section key={day}>
            <div className="fp-card-head fp-statement-day">
              <h2>
                {Number.isFinite(list[0].timestamp)
                  ? new Intl.DateTimeFormat('pt-BR', {
                      day: '2-digit',
                      month: 'long',
                      timeZone: 'America/Sao_Paulo',
                    }).format(list[0].timestamp)
                  : day}
              </h2>
              {index === 0 && printButton}
            </div>
            <div className="fp-list">
              {list.map((tx) => {
                const hour = formatBrDateTime(tx.timestamp).split(' ')[1] ?? '';
                return (
                  <div key={tx.id} className="fp-list-row">
                    <IconCircle icon={typeIcon(tx.type)} />
                    <span className="fp-list-grow">
                      <strong>{names.get(tx.customerId) ?? 'Cliente'}</strong>
                      <span>
                        {tx.description || 'Lançamento'} · {hour}
                      </span>
                    </span>
                    <span className="fp-list-amt" style={{ color: amountColor(tx.type) }}>
                      {tx.type === 'PAYMENT' ? '+ ' : ''}
                      {formatCurrency(tx.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

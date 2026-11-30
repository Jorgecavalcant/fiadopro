import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Minus, Undo2, type LucideIcon } from 'lucide-react';
import type { Customer, Transaction } from '../types';
import { esc } from '../utils/escapeHtml';
import { formatBrDate, formatBrDateTime } from '../utils/formatBr';
import { periodRange, periodToReceive, sumConfirmed, type PeriodPreset } from '../utils/ledgerPeriod';
import BrDateField from './BrDateField';
import { Chip } from './ui/Chip';
import { EmptyState } from './ui/EmptyState';
import { IconCircle } from './ui/IconCircle';
import { SearchField } from './ui/SearchField';
import { Notice } from './ui/Notice';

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
  transactions,
  customers,
  formatCurrency,
}: {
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

  const names = useMemo(() => new Map(customers.map((customer) => [customer.id, customer.name])), [customers]);
  const range = periodRange(preset, Date.now(), { from: fromDate, to: toDate });
  const inPeriod = transactions.filter(
    (tx) => tx.status === 'CONFIRMED' && !tx.deletedAt && tx.timestamp >= range.from && tx.timestamp <= range.to,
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
    { label: 'Me pagaram', value: sums.payment, tone: 'paid' as const },
    { label: 'Devolvido', value: sums.refund },
    { label: 'Abatido', value: sums.abatement },
    {
      label: 'Falta receber no período',
      value: toReceive,
      hint: 'Quanto do que Me devem no período ainda não voltou',
    },
  ];

  const downloadPdf = () => {
    const periodLabel = `${formatBrDate(range.from)} a ${formatBrDate(range.to)}`;
    const summary = cards
      .map(
        (card) =>
          `<div><span>${esc(card.label)}</span><strong>${esc(formatCurrency(card.value))}</strong></div>`,
      )
      .join('');
    const body = visible
      .map((tx) => {
        const when = formatBrDateTime(tx.timestamp);
        return `<tr><td>${esc(when)}</td><td>${esc(names.get(tx.customerId) ?? 'Cliente')}</td><td>${esc(tx.description || 'Lançamento')}</td><td style="text-align:right;color:${amountColor(tx.type)}">${esc(formatCurrency(tx.amount))}</td></tr>`;
      })
      .join('');
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Fiado Pro — Extrato geral</title>
<style>@page{margin:16mm}*{box-sizing:border-box}body{font-family:"IBM Plex Sans",sans-serif;padding:24px;color:#141820}h1{font-size:22px;color:#1B2450}p{color:#4b5563}.brand{font-weight:700;letter-spacing:.04em;color:#1B2450}.sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:18px 0}.sum div{border:1px solid #d8d9d4;padding:10px}.sum span{display:block;font-size:12px}.sum strong{font-size:15px}table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}td{padding:8px 6px;border-bottom:1px solid #d8d9d4;font-size:12px} @media print{body{padding:0}}</style></head>
<body><div class="brand">FIADO PRO</div><h1>Extrato geral</h1><p>Período: ${esc(periodLabel)}</p><div class="sum">${summary}</div>
<table><thead><tr><th>Data</th><th>Cliente</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>${body}</tbody></table><p>Gerado em ${esc(formatBrDateTime(Date.now()))}</p>
<script>window.onload=function(){window.print();}</script></body></html>`;
    const win = window.open('', '_blank');
    if (!win) { setPrintNotice('Permita pop-ups para abrir a impressão do extrato.'); return; }
    win.document.write(html);
    win.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {PRESETS.map((item) => (
          <Chip key={item.id} label={item.label} selected={preset === item.id} onClick={() => setPreset(item.id)} />
        ))}
      </div>
      {preset === 'custom' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <BrDateField value={fromDate} onChange={setFromDate} ariaLabel="Data inicial" />
          <BrDateField value={toDate} onChange={setToDate} ariaLabel="Data final" />
        </div>
      ) : null}
      <div className="fp-stat-grid">
        {cards.map((card) => {
          const valueColor =
            'tone' in card && card.tone === 'debt'
              ? 'var(--fp-debt)'
              : 'tone' in card && card.tone === 'paid'
                ? 'var(--fp-received)'
                : 'var(--fp-text)';
          return (
            <article key={card.label} className="fp-card" style={{ padding: 14, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--fp-muted)' }}>{card.label}</p>
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: 15,
                  fontWeight: 600,
                  color: valueColor,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatCurrency(card.value)}
              </p>
              {card.hint ? (
                <p style={{ margin: '6px 0 0', fontSize: 13, fontWeight: 400, color: 'var(--fp-muted)' }}>{card.hint}</p>
              ) : null}
            </article>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {TYPES.map((item) => (
          <Chip key={item.id} label={item.label} selected={typeFilter === item.id} onClick={() => setTypeFilter(item.id)} />
        ))}
      </div>
      <SearchField value={query} onChange={setQuery} label="Buscar cliente" />
      <button type="button" className="fp-btn fp-btn-secondary fp-btn-block" onClick={downloadPdf}>
        Baixar PDF
      </button>
      {printNotice && <Notice title="Impressão indisponível" role="status">{printNotice}</Notice>}
      {visible.length === 0 ? (
        <EmptyState text="Nenhuma movimentação neste período" />
      ) : (
        [...groups.entries()].map(([day, list]) => (
          <section key={day}>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--fp-muted)' }}>{day}</p>
            <div className="fp-list">
              {list.map((tx) => {
                const when = formatBrDateTime(tx.timestamp);
                const hour = when.split(' ')[1] ?? '';
                return (
                  <div key={tx.id} className="fp-list-row" style={{ cursor: 'default' }}>
                    <IconCircle icon={typeIcon(tx.type)} />
                    <span className="fp-list-grow">
                      <strong>{names.get(tx.customerId) ?? 'Cliente'}</strong>
                      <span>
                        {tx.description || 'Lançamento'} · {hour}
                      </span>
                    </span>
                    <span className="fp-list-amt" style={{ color: amountColor(tx.type) }}>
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

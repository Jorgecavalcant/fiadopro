import { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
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
import { esc } from '../utils/escapeHtml';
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

  const downloadPdf = () => {
    const periodLabel = `${formatBrDate(range.from)} a ${formatBrDate(range.to)}`;
    const summary = [...cards, outstanding]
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
<style>@page{margin:16mm}*{box-sizing:border-box}body{font-family:system-ui,sans-serif;padding:24px;color:#141820}h1{font-size:22px;color:${getComputedStyle(document.documentElement).getPropertyValue('--fp-brand').trim() || '#094d38'}}p{color:#4b5563}.brand{font-weight:700;letter-spacing:.04em;color:${getComputedStyle(document.documentElement).getPropertyValue('--fp-brand').trim() || '#094d38'}}.sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:18px 0}.sum div{border:1px solid #d8d9d4;padding:10px}.sum span{display:block;font-size:12px}.sum strong{font-size:15px}table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}td{padding:8px 6px;border-bottom:1px solid #d8d9d4;font-size:12px} @media print{body{padding:0}}</style></head>
<body><div class="brand">FIADO PRO</div><h1>Extrato geral</h1><p>Período: ${esc(periodLabel)}. Totais de todo o período; busca e tipo filtram apenas a lista.</p><div class="sum">${summary}</div>
<table><thead><tr><th>Data</th><th>Cliente</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>${body}</tbody></table><p>Gerado em ${esc(formatBrDateTime(Date.now()))}</p>
<script>window.onload=function(){window.print();}</script></body></html>`;
    if (Capacitor.isNativePlatform()) {
      void Filesystem.writeFile({ path: `extrato-fiado-pro-${Date.now()}.html`, data: html, directory: Directory.Cache }).then(async ({ uri }) => {
        await Share.share({ title: 'Extrato Fiado Pro', text: `Extrato de ${periodLabel}`, url: uri, dialogTitle: 'Compartilhar extrato' });
      }).catch(() => setPrintNotice('Não foi possível preparar o extrato neste aparelho. Tente novamente ou abra o Fiado Pro no navegador.'));
      return;
    }
    const win = window.open('', '_blank');
    if (!win) {
      setPrintNotice('Permita pop-ups para abrir a impressão do extrato.');
      return;
    }
    win.document.write(html);
    win.document.close();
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

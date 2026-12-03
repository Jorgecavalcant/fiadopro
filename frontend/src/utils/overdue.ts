/**
 * Atraso do Fiado Pro.
 * Conta dívida confirmada ou pendente, em aberto, com vencimento anterior a hoje
 * no fuso America/Sao_Paulo. Sem vencimento nunca é atraso.
 * Em aberto = o cliente ainda tem saldo positivo (rawBalance > 0).
 *
 * O vencimento gravado pelo calendário é meia-noite UTC (o dia que o
 * lojista escolheu). "Hoje" é o dia civil em São Paulo.
 */

import type { Transaction } from '../types';
import { remainingDebtCents } from './pixCharge';

export const SAO_PAULO_TZ = 'America/Sao_Paulo';

export interface OverdueTx {
  id?: string;
  customerId: string;
  type: string;
  status: string;
  deletedAt?: number | null;
  amount: number;
  dueDate?: number | null;
}

export interface OverdueCustomer {
  id: string;
  rawBalance: number;
}

export interface OverdueResult {
  /** Quantidade de lançamentos vencidos que entram na conta. */
  count: number;
  /** Soma desses lançamentos — não o saldo inteiro do cliente. */
  amount: number;
  customerIds: string[];
  customers: Array<{
    customerId: string;
    amount: number;
    count: number;
    transactions: Array<{ id: string; amount: number }>;
  }>;
}

/** Dia civil YYYY-MM-DD do vencimento escolhido no calendário. */
export function dueDayKey(dueDate: number): string {
  const d = new Date(dueDate);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Dia civil de hoje em America/Sao_Paulo, YYYY-MM-DD. */
export function todayKey(now: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(now));
}

export function isDueBeforeToday(dueDate: number, now: number): boolean {
  return dueDayKey(dueDate) < todayKey(now);
}

export function formatDueDate(dueDate?: number | null): string {
  if (dueDate == null || !Number.isFinite(dueDate)) return 'Sem vencimento';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(dueDate));
}

export function isOverdueDebt(tx: OverdueTx, rawBalance: number, now: number = Date.now()): boolean {
  if (rawBalance <= 0) return false;
  if (tx.type !== 'DEBT' || !['CONFIRMED', 'PENDING'].includes(tx.status) || tx.deletedAt != null) return false;
  if (tx.dueDate == null || !Number.isFinite(tx.dueDate)) return false;
  return isDueBeforeToday(tx.dueDate, now);
}

export function summarizeOverdue(
  transactions: OverdueTx[],
  customers: OverdueCustomer[],
  now: number = Date.now(),
): OverdueResult {
  const openIds = new Set(customers.filter((c) => c.rawBalance > 0).map((c) => c.id));
  const customerIds = new Set<string>();
  const overdueEntriesByCustomer = new Map<string, Array<{ id: string; amount: number; dueDate: number }>>();
  let count = 0;
  for (const tx of transactions) {
    if (!openIds.has(tx.customerId)) continue;
    const customer = customers.find((c) => c.id === tx.customerId);
    if (!customer || !isOverdueDebt(tx, customer.rawBalance, now)) continue;
    count += 1;
    customerIds.add(tx.customerId);
    const entries = overdueEntriesByCustomer.get(tx.customerId) || [];
    const amount = tx.id ? remainingDebtCents(tx as Transaction, transactions as Transaction[]) / 100 : tx.amount;
    if (amount <= 0) continue;
    entries.push({ id: tx.id ?? `${tx.customerId}:${count}`, amount, dueDate: tx.dueDate });
    overdueEntriesByCustomer.set(tx.customerId, entries);
  }
  const customersWithOverdue = [...overdueEntriesByCustomer].map(([id, entries]) => {
    const customer = customers.find((entry) => entry.id === id);
    let remaining = customer?.rawBalance ?? 0;
    const transactions = [...entries]
      .sort((a, b) => a.dueDate - b.dueDate)
      .flatMap(({ id: transactionId, amount: transactionAmount }) => {
        const allocated = Math.min(transactionAmount, Math.max(0, remaining));
        remaining -= allocated;
        return allocated > 0 ? [{ id: transactionId, amount: allocated }] : [];
      });
    const amount = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
    return {
      customerId: id,
      amount,
      count: transactions.length,
      transactions,
    };
  }).filter((row) => row.count > 0);
  const amount = customersWithOverdue.reduce((sum, row) => sum + row.amount, 0);
  const visibleCount = customersWithOverdue.reduce((sum, row) => sum + row.count, 0);
  return {
    count: visibleCount,
    amount,
    customerIds: customersWithOverdue.map((row) => row.customerId),
    customers: customersWithOverdue,
  };
}

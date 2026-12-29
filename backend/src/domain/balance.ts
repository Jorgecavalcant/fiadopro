/**
 * Saldo do cliente. Uma regra só, usada pela tela e pelo servidor.
 *
 * Positivo: o cliente deve ao lojista.
 * Negativo: o lojista deve ao cliente (crédito).
 *
 * DEBT aumenta o que o cliente deve.
 * PAYMENT e ABATIMENTO diminuem.
 * REFUND é a devolução em dinheiro que o lojista faz a quem está no crédito.
 * Ela aumenta o saldo e aproxima esse crédito de zero. Não é pagamento.
 *
 * Abatimento é desconto na dívida: entra como ABATIMENTO e diminui o saldo.
 * Acerto de lucro não é um tipo. O botão da tela grava um DEBT no valor do
 * crédito ("Crédito absorvido como lucro"), o que também leva o saldo a zero.
 * A estratégia PROFIT só esconde o saldo negativo na tela. O saldo bruto fica.
 */

export interface LedgerEntry {
  type: string;
  amount: number;
  id?: string;
  timestamp?: number;
  customerId?: string;
  appliesToTransactionId?: string;
  installmentGroupId?: string;
  selectedDebtIds?: string[];
  allocations?: Array<{ debtId: string; amount: number }>;
  status?: string;
  deletedAt?: unknown;
  deleted_at?: unknown;
}

export interface DebtBalanceEntry extends LedgerEntry { id: string; }
/** Aloca pagamentos em centavos, limita cada pagamento ao recebido e cada baixa ao saldo aberto. */
export function reconcileDebtBalances(debts: DebtBalanceEntry[], entries: LedgerEntry[]): Map<string, number> {
  const activeDebts = debts.filter((d) => isActiveBalanceEntry(d)).sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0) || a.id.localeCompare(b.id));
  const balances = new Map(activeDebts.map((d) => [d.id, Math.max(0, Math.round(d.amount * 100))]));
  const payments = entries.filter((e) => (e.type === 'PAYMENT' || e.type === 'ABATIMENTO') && isActiveBalanceEntry(e)).sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0) || (a.id ?? '').localeCompare(b.id ?? ''));
  const unallocated: Array<{ cents: number; debtIds: string[] }> = [];
  const queue = (cents: number, debtIds: string[]) => {
    if (cents > 0) unallocated.push({ cents, debtIds });
  };
  const apply = (id: string, cents: number) => {
    const open = balances.get(id);
    if (open === undefined) return cents;
    const used = Math.min(open, Math.max(0, cents));
    balances.set(id, open - used);
    return Math.max(0, cents - used);
  };
  for (const payment of payments) {
    let available = Math.max(0, Math.round(payment.amount * 100));
    if (payment.allocations?.length) {
      for (const allocation of payment.allocations) {
        const requested = Math.max(0, Math.round(allocation.amount * 100));
        const applied = Math.min(available, requested);
        available -= applied;
        const excess = apply(allocation.debtId, applied);
        if (payment.type === 'PAYMENT') queue(excess, [allocation.debtId]);
      }
      if (payment.type === 'PAYMENT') queue(available, payment.allocations.map((allocation) => allocation.debtId));
    } else if (payment.appliesToTransactionId) {
      const target = activeDebts.find((d) => d.id === payment.appliesToTransactionId);
      if (target) {
        const scope = target.installmentGroupId
          ? activeDebts.filter((d) => d.installmentGroupId === target.installmentGroupId).map((d) => d.id)
          : [target.id];
        const excess = apply(target.id, available);
        if (payment.type === 'PAYMENT') queue(excess, scope);
      }
    } else if (payment.selectedDebtIds?.length) {
      for (const id of payment.selectedDebtIds) {
        if (available <= 0) break;
        const used = Math.min(balances.get(id) ?? 0, available);
        balances.set(id, (balances.get(id) ?? 0) - used);
        available -= used;
      }
      if (payment.type === 'PAYMENT') queue(available, payment.selectedDebtIds);
    } else if (payment.installmentGroupId) {
      for (const debt of activeDebts.filter((d) => d.installmentGroupId === payment.installmentGroupId)) {
        if (available <= 0) break;
        const used = Math.min(balances.get(debt.id) ?? 0, available);
        balances.set(debt.id, (balances.get(debt.id) ?? 0) - used);
        available -= used;
      }
      if (payment.type === 'PAYMENT') queue(available, activeDebts.filter((d) => d.installmentGroupId === payment.installmentGroupId).map((d) => d.id));
    } else queue(available, activeDebts.map((d) => d.id));
  }
  for (const pool of unallocated) {
    for (const debtId of pool.debtIds) {
      if (pool.cents <= 0) break;
      const used = Math.min(balances.get(debtId) ?? 0, pool.cents);
      balances.set(debtId, (balances.get(debtId) ?? 0) - used);
      pool.cents -= used;
    }
  }
  return balances;
}

function isActiveBalanceEntry(entry: LedgerEntry): boolean {
  const deleted = entry.deletedAt != null || entry.deleted_at != null;
  return !deleted && (!entry.status || ['CONFIRMED', 'PENDING'].includes(entry.status));
}

/** 1 aumenta o saldo. -1 diminui. Tipo desconhecido não mexe no saldo. */
export function balanceSign(type: string): number {
  if (type === 'DEBT' || type === 'REFUND') return 1;
  if (type === 'PAYMENT' || type === 'ABATIMENTO') return -1;
  return 0;
}

export function computeRawBalance(entries: LedgerEntry[]): number {
  const cents = entries.reduce(
    (total, entry) => {
      if (!isActiveBalanceEntry(entry)) {
        return total;
      }
      return total + balanceSign(entry.type) * Math.round(entry.amount * 100);
    },
    0,
  );
  return cents / 100;
}

/** O pagamento passaria do zero e deixaria crédito para o cliente. */
export function paymentLeavesCredit(balance: number, amount: number): boolean {
  return Math.round(balance * 100) - Math.round(amount * 100) < 0;
}

/**
 * Expressão SQL do saldo canônico. O prefixo é o alias da tabela, com ponto.
 * Exemplo: canonicalBalanceExpr('t.')
 */
export function canonicalBalanceExpr(prefix = ''): string {
  return `COALESCE(SUM(CASE
    WHEN ${prefix}type = 'DEBT' THEN ${prefix}amount
    WHEN ${prefix}type = 'REFUND' THEN ${prefix}amount
    WHEN ${prefix}type IN ('PAYMENT', 'ABATIMENTO') THEN -${prefix}amount
    ELSE 0
  END) FILTER (WHERE ${prefix}status IN ('CONFIRMED', 'PENDING') AND ${prefix}deleted_at IS NULL), 0)`;
}

/** @deprecated Use canonicalBalanceExpr for the confirmed + pending ledger. */
export const confirmedBalanceExpr = canonicalBalanceExpr;

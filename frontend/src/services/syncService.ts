import { Customer, Transaction } from '../types';
import { DATA_EPOCH_KEY, MIGRATED_FLAG } from './localBusinessCache';

/**
 * Sincronização servidor↔localStorage.
 * Logado: servidor é a fonte de verdade; localStorage segue como cache
 * offline (o App continua persistindo tudo lá). Deslogado: nada muda.
 *
 * Modelo: pull inicial (com migração única do legado) + push por diff
 * imediato e rechecagem com debounce. IDs são UUIDs gerados no cliente, e o
 * backend faz upsert idempotente — reenviar nunca duplica.
 */

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
const PUSH_DEBOUNCE_MS = 4000;

interface ServerCustomer {
  id: string;
  registration_data?: Customer['registrationData'] | null;
  linked_user_id: string | null;
  is_active?: boolean;
  name: string;
  phone: string;
  email: string | null;
  pix_key: string | null;
  trusted: boolean;
  overpayment_strategy: 'PROFIT' | 'RETURN';
  notes: Customer['notes'];
  score: number | null;
  created_at: string;
  pending_count?: string | number;
  counterpart_closed?: boolean;
  is_counterpart?: boolean;
  balance?: string | number;
}

interface ServerTransaction {
  id: string;
  customer_id: string;
  type: Transaction['type'];
  status: Transaction['status'];
  deleted_at?: string | null;
  amount: string | number;
  description: string;
  occurred_at: string;
  due_date: string | null;
  payment_method: Transaction['paymentMethod'] | null;
  attachment: Transaction['attachment'] | null;
  installment_number: number | null;
  total_installments: number | null;
  installment_group_id: string | null;
  applies_to_transaction_id?: string | null;
  selected_debt_ids?: string[] | null;
  allocations?: Array<{ debtId: string; amount: number | string }>;
  interest_rate: number | null;
  event_id: string | null;
  created_by_user_id?: string | null;
  owner_user_id?: string | null;
}

export interface TransactionHistoryEvent {
  id: string;
  type: 'CREATED' | 'APPROVED' | 'REJECTED' | 'RESENT' | 'CANCELLED';
  actor: { id: string; displayName: string };
  occurredAt: string;
  note: string | null;
}

export async function fetchTransactionHistory(
  id: string,
): Promise<TransactionHistoryEvent[] | null> {
  const data = await jsonFetch(`/transactions/${encodeURIComponent(id)}/events`);
  if (!data || !Array.isArray(data.events)) return null;
  return data.events as TransactionHistoryEvent[];
}

export interface InboxItem {
  id: string;
  type: Transaction['type'];
  status: Transaction['status'];
  amount: string | number;
  description: string;
  occurred_at: string;
  due_date: string | null;
  attachment: Transaction['attachment'] | null;
  created_at: string;
  customer_name: string;
  /** A OUTRA pessoa nessa relação — quem lançou (se sou o vinculado) ou meu cliente (se sou o dono). */
  counterpart_id: string;
  counterpart_name: string;
  counterpart_phone: string | null;
  is_read?: boolean;
}

export async function markNotificationRead(key: string): Promise<boolean> {
  return Boolean(
    await jsonFetch('/notifications/reads', { method: 'POST', body: JSON.stringify({ key }) }),
  );
}

export interface SentPendingItem extends InboxItem {
  linked: boolean;
  rejection_reason?: string | null;
}

export async function fetchSentPending(): Promise<SentPendingItem[]> {
  const data = await jsonFetch('/inbox/sent');
  return data ? (data.items as SentPendingItem[]) : [];
}

export async function fetchNotificationReads(): Promise<string[]> {
  const data = await jsonFetch('/notifications/reads');
  return data
    ? ((data.reads as Array<{ notification_key: string }> | undefined) ?? []).map(
        (read) => read.notification_key,
      )
    : [];
}

export interface Counterpart {
  owner_id: string;
  owner_name: string;
  owner_phone: string | null;
  owner_pix_key: string | null;
  owner_closed?: boolean;
  customer_id: string;
  balance: string | number;
  pending_count: string | number;
  confirmed_count: string | number;
  last_activity: string | null;
}

const jsonFetch = async (
  path: string,
  init?: RequestInit,
): Promise<Record<string, unknown> | null> => {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok || data?.success === false) return null;
    return data;
  } catch {
    return null; // offline/erro de rede → chamador degrada para o cache local
  }
};

async function readTransactionPages(
  first: Record<string, unknown>,
  mayContinue: () => boolean = () => true,
): Promise<ServerTransaction[] | null> {
  if (!Array.isArray(first.transactions)) return null;
  const rows = [...first.transactions] as ServerTransaction[];
  let cursor = first.next_cursor as { time?: unknown; id?: unknown } | null | undefined;
  const seen = new Set<string>();
  while (cursor) {
    if (typeof cursor.time !== 'string' || typeof cursor.id !== 'string') return null;
    const key = new URLSearchParams({ cursor_time: cursor.time, cursor_id: cursor.id }).toString();
    if (seen.has(key)) return null;
    seen.add(key);
    const page = await jsonFetch(`/transactions?${key}`);
    if (!mayContinue() || !page || !Array.isArray(page.transactions)) return null;
    rows.push(...page.transactions as ServerTransaction[]);
    cursor = page.next_cursor as typeof cursor;
  }
  return rows;
}

const toClientCustomer = (s: ServerCustomer, local?: Customer): Customer => ({
  ...(local ?? {}),
  id: s.id,
  registrationData: s.is_counterpart ? undefined : s.registration_data ?? undefined,
  isActive: s.is_active !== false,
  linkedUserId: s.linked_user_id,
  name: s.name,
  phone: s.phone,
  email: s.email ?? undefined,
  pixKey: s.pix_key ?? undefined,
  trusted: s.trusted,
  overpaymentStrategy: s.overpayment_strategy,
  notes: s.notes ?? local?.notes ?? [],
  score: s.is_counterpart ? undefined : s.score ?? local?.score,
  createdAt: local?.createdAt ?? new Date(s.created_at).getTime(),
  counterpartClosed: s.counterpart_closed === true,
  isCounterpart: s.is_counterpart === true,
  serverBalance: s.balance === undefined ? undefined : Number(s.balance),
});

const toClientTransaction = (s: ServerTransaction, local?: Transaction): Transaction => ({
  ...(local ?? {}),
  pixPendingSync: undefined,
  allocationPendingSync: undefined,
  id: s.id,
  createdByUserId: s.created_by_user_id ?? local?.createdByUserId,
  ownerUserId: s.owner_user_id ?? local?.ownerUserId,
  customerId: s.customer_id,
  type: s.type,
  status: s.status,
  deletedAt: s.deleted_at ? new Date(s.deleted_at).getTime() : null,
  amount: Number(s.amount),
  description: s.description,
  timestamp: local?.timestamp ?? new Date(s.occurred_at).getTime(),
  dueDate: s.due_date ? new Date(s.due_date).getTime() : local?.dueDate,
  paymentMethod: s.payment_method ?? local?.paymentMethod,
  attachment: s.attachment ?? local?.attachment,
  installmentNumber: s.installment_number ?? local?.installmentNumber,
  totalInstallments: s.total_installments ?? local?.totalInstallments,
  installmentGroupId: s.installment_group_id ?? local?.installmentGroupId,
  appliesToTransactionId: s.applies_to_transaction_id ?? local?.appliesToTransactionId,
  selectedDebtIds: s.selected_debt_ids ?? undefined,
  allocations: s.allocations?.map((a) => ({ debtId: a.debtId, amount: Number(a.amount) })) ?? local?.allocations,
  isInstallmentSettlement: local?.isInstallmentSettlement,
  interestRate: s.interest_rate ?? local?.interestRate,
  // eventId e fromUserId são conceitos locais — preservados do cache
  eventId: s.event_id ?? local?.eventId,
  fromUserId: local?.fromUserId,
});

const toServerTransactionBody = (t: Transaction) => ({
  id: t.id,
  customer_id: t.customerId,
  type: t.type,
  amount: t.amount,
  description: t.description ?? '',
  occurred_at: t.timestamp,
  due_date: t.dueDate ?? null,
  payment_method: t.paymentMethod ?? null,
  attachment: t.attachment ?? null,
  installment_number: t.installmentNumber ?? null,
  total_installments: t.totalInstallments ?? null,
  installment_group_id: t.installmentGroupId ?? null,
  applies_to_transaction_id: t.appliesToTransactionId ?? null,
  selected_debt_ids: t.selectedDebtIds ?? [],
  interest_rate: t.interestRate ?? null,
  event_id: t.eventId ?? null,
});

const toServerCustomerBody = (c: Customer) => ({
  id: c.id,
  ...(c.registrationData ? { registration_data: c.registrationData } : {}),
  name: c.name,
  phone: c.phone,
  email: c.email || null,
  pix_key: c.pixKey || null,
  trusted: c.trusted ?? false,
  overpayment_strategy: c.overpaymentStrategy ?? 'RETURN',
  notes: c.notes ?? [],
  score: typeof c.score === 'number' ? Math.round(c.score) : null,
});

/** Estado da última sincronização — base do diff do push. */
let shadowCustomers = new Map<string, string>();
let shadowTransactions = new Map<string, string>();
let blockedPhone = new Map<string, string>();
let waitingCredit = new Map<string, string>();
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pushQueue: Promise<void> = Promise.resolve();
let syncGeneration = 0;

const fingerprintCustomer = (c: Customer): string => JSON.stringify(toServerCustomerBody(c));
const fingerprintTransaction = (t: Transaction): string =>
  `${JSON.stringify(toServerTransactionBody(t))}|${t.creditConfirmed === true ? '1' : '0'}|${t.isInstallmentSettlement === true ? 'S' : 'N'}`;

/** Só envia a confirmação quando o lojista já aceitou na tela. */
function withCreditFlag(payment: Transaction): Record<string, unknown> {
  const body = toServerTransactionBody(payment);
  return {
    ...body,
    ...(payment.isInstallmentSettlement === true ? { isInstallmentSettlement: true } : {}),
    ...(payment.type === 'PAYMENT' && payment.creditConfirmed === true ? { confirmCredit: true } : {}),
  };
}

export interface BootstrapResult {
  customers: Customer[];
  transactions: Transaction[];
  online: boolean;
  /** Servidor pediu reset (data_epoch novo) — App deve limpar eventos/dívidas/histórico. */
  cacheReset: boolean;
}

function readServerDataEpoch(me: Record<string, unknown> | null): string | null {
  const raw = me?.dataEpoch;
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

/**
 * Pull inicial pós-login. Migra o legado local uma única vez e devolve o
 * estado do servidor mesclado com campos exclusivamente locais.
 * Se data_epoch do servidor divergir do gravado no cliente, descarta o
 * cache de negócio (não importa, não concatena só-locais, não empurra lixo).
 */
export async function bootstrapSync(
  localCustomers: Customer[],
  localTransactions: Transaction[],
  mayContinue: () => boolean = () => true,
  options: { allowLegacyImport?: boolean } = {},
): Promise<BootstrapResult> {
  const cancelledResult = (): BootstrapResult => ({
    customers: localCustomers,
    transactions: localTransactions,
    online: false,
    cacheReset: false,
  });
  if (!mayContinue()) return cancelledResult();
  // 0. Epoch do servidor — reset de dados em produção invalida o cache local
  const me = await jsonFetch('/auth/me');
  if (!mayContinue()) return cancelledResult();
  const serverEpoch = readServerDataEpoch(me);
  const localEpoch = localStorage.getItem(DATA_EPOCH_KEY);
  const epochMismatch = Boolean(serverEpoch && serverEpoch !== localEpoch);

  let workingCustomers = localCustomers;
  let workingTransactions = localTransactions;
  let cacheReset = false;

  if (options.allowLegacyImport === false) {
    cacheReset = localCustomers.length > 0 || localTransactions.length > 0;
    workingCustomers = [];
    workingTransactions = [];
    localStorage.setItem(MIGRATED_FLAG, '1');
    if (serverEpoch) localStorage.setItem(DATA_EPOCH_KEY, serverEpoch);
  }

  if (epochMismatch && serverEpoch) {
    cacheReset = true;
    workingCustomers = [];
    workingTransactions = [];
    // Marca migrado para não reenviar lixo via /sync/import se o STORAGE_KEY
    // ainda tiver resíduos até o App limpar o estado React.
    localStorage.setItem(MIGRATED_FLAG, '1');
    if (serverEpoch) localStorage.setItem(DATA_EPOCH_KEY, serverEpoch);
  }

  // 1. Migração única do estado local pré-servidor
  let heldForCredit: string[] = [];
  if (
    options.allowLegacyImport !== false &&
    !localStorage.getItem(MIGRATED_FLAG) &&
    (workingCustomers.length > 0 || workingTransactions.length > 0)
  ) {
    if (!mayContinue()) return cancelledResult();
    const imported = await jsonFetch('/sync/import', {
      method: 'POST',
      body: JSON.stringify({
        customers: workingCustomers.map((c) => ({
          id: c.id,
          registrationData: c.registrationData,
          name: c.name,
          phone: c.phone || '',
          email: c.email || null,
          pixKey: c.pixKey || null,
          trusted: c.trusted,
          overpaymentStrategy: c.overpaymentStrategy,
          notes: c.notes,
          score: typeof c.score === 'number' ? Math.round(c.score) : null,
          createdAt: c.createdAt,
        })),
        transactions: workingTransactions.filter((t) => !t.pixPendingSync && !t.allocationPendingSync).map((t) => ({
          id: t.id,
          customerId: t.customerId,
          type: t.type,
          amount: t.amount,
          description: t.description ?? '',
          timestamp: t.timestamp,
          dueDate: t.dueDate ?? null,
          paymentMethod: t.paymentMethod ?? null,
          attachment: t.attachment ?? null,
          installmentNumber: t.installmentNumber ?? null,
          totalInstallments: t.totalInstallments ?? null,
          installmentGroupId: t.installmentGroupId ?? null,
          appliesToTransactionId: t.appliesToTransactionId ?? null,
          selectedDebtIds: t.selectedDebtIds,
          isInstallmentSettlement: t.isInstallmentSettlement ?? false,
          interestRate: t.interestRate ?? null,
          eventId: t.eventId ?? null,
        })),
      }),
    });
    if (!mayContinue()) return cancelledResult();
    if (imported) {
      localStorage.setItem(MIGRATED_FLAG, '1');
      const held = imported.creditConfirmationRequired;
      if (Array.isArray(held)) {
        heldForCredit = held.filter((id): id is string => typeof id === 'string');
      }
    }
  }

  // 2. Pull do servidor (fonte de verdade)
  if (!mayContinue()) return cancelledResult();
  const [customersData, transactionsData] = await Promise.all([
    jsonFetch('/customers'),
    jsonFetch('/transactions'),
  ]);
  if (!mayContinue()) return cancelledResult();
  if (!customersData || !transactionsData) {
    return {
      customers: workingCustomers,
      transactions: workingTransactions,
      online: false,
      cacheReset,
    };
  }
  const serverRows = await readTransactionPages(transactionsData, mayContinue);
  if (!mayContinue()) return cancelledResult();
  if (!serverRows) return { customers: workingCustomers, transactions: workingTransactions, online: false, cacheReset };

  const localCustomerById = new Map(workingCustomers.map((c) => [c.id, c]));
  const localTransactionById = new Map(workingTransactions.map((t) => [t.id, t]));

  const serverCustomerIds = new Set((customersData.customers as ServerCustomer[]).map((s) => s.id));
  let customers = (customersData.customers as ServerCustomer[]).map((s) =>
    toClientCustomer(s, localCustomerById.get(s.id)),
  );
  // Clientes só-locais: só preserva se o epoch bate (pendências reais da sessão).
  // Após reset de dados, concatenar recolocaria lixo no push.
  if (!cacheReset) {
    customers = customers.concat(workingCustomers.filter((c) => !serverCustomerIds.has(c.id)));
  }
  const serverTransactions = serverRows.map((s) =>
    toClientTransaction(s, localTransactionById.get(s.id)),
  );
  const serverTransactionIds = new Set(serverTransactions.map((t) => t.id));
  const heldIds = new Set(heldForCredit);
  const pendingDebtIds = new Set(workingTransactions.filter((t) => t.allocationPendingSync).flatMap((t) => t.selectedDebtIds ?? []));
  const transactions = cacheReset
    ? serverTransactions
    : serverTransactions.concat(
        workingTransactions.filter((t) => (heldIds.has(t.id) || t.pixPendingSync === true || t.allocationPendingSync === true || pendingDebtIds.has(t.id)) && !serverTransactionIds.has(t.id)),
      );

  // 3. Registrar shadow para o diff do push. O item que espera confirmação
  // fica de fora, para o próximo envio pedir o aceite na tela.
  // Após cacheReset, shadow = só servidor → push não reenvia o descartado.
  shadowCustomers = new Map(customers.filter((c) => serverCustomerIds.has(c.id)).map((c) => [c.id, fingerprintCustomer(c)]));
  shadowTransactions = new Map(serverTransactions.map((t) => [t.id, fingerprintTransaction(t)]));

  if (serverEpoch && !localStorage.getItem(DATA_EPOCH_KEY)) {
    localStorage.setItem(DATA_EPOCH_KEY, serverEpoch);
  }

  return { customers, transactions, online: true, cacheReset };
}

export type StatusPatch = { id: string; status: Transaction['status']; synced?: boolean; allocations?: Transaction['allocations'] };
export type BalancePatch = { id: string; balance: number };
export type TransactionRejectionNotice = {
  id: string;
  message: string;
  transaction?: Transaction;
};

const installmentRejectionMessages: Record<string, string> = {
  INSTALLMENT_ALREADY_PAID: 'Esta parcela já foi paga em outro aparelho. O lançamento local foi removido.',
  INSTALLMENT_AMOUNT_EXCEEDS_BALANCE: 'O valor excede o saldo restante da parcela ou empréstimo. O lançamento local foi removido.',
  INVALID_SETTLEMENT_AMOUNT: 'A quitação precisa corresponder ao saldo total restante. O lançamento local foi removido.',
  INVALID_REFERENCE: 'A parcela ou empréstimo não está mais disponível. O lançamento local foi removido.',
  INSTALLMENT_PAYMENT_IMMUTABLE: 'O lançamento de parcelas foi atualizado no servidor porque seu valor ou vínculo não pode ser editado.',
  DEBT_HAS_ALLOCATIONS: 'Este lançamento possui pagamentos vinculados ativos. Cancele os pagamentos antes de alterá-lo.',
};

/**
 * Push por diff imediato, com execuções serializadas. Cria/atualiza no servidor o que mudou
 * localmente; devolve via callback os status decididos pelo servidor
 * (ex.: lançamento contra cliente vinculado volta como PENDING).
 */
export function schedulePush(
  loggedIn: boolean,
  customers: Customer[],
  transactions: Transaction[],
  onStatusFromServer: (patches: StatusPatch[]) => void,
  onCreditNeeded?: (transactionId: string) => void,
  onDuplicatePhone?: (notice: { id: string; message: string }) => void,
  onBalancesFromServer?: (patches: BalancePatch[]) => void,
  onTransactionRejected?: (notice: TransactionRejectionNotice) => void,
): void {
  if (!loggedIn) return;
  if (pushTimer) clearTimeout(pushTimer);
  const generation = syncGeneration;
  const push = () => {
    const run = () =>
      pushLocalChanges(
        customers,
        transactions,
        onStatusFromServer,
        onCreditNeeded,
        onDuplicatePhone,
        onBalancesFromServer,
        generation,
        onTransactionRejected,
      );
    pushQueue = pushQueue
      .then(() => (generation === syncGeneration ? run() : undefined))
      .catch(() => undefined);
  };
  push();
  pushTimer = setTimeout(() => {
    pushTimer = null;
    push();
  }, PUSH_DEBOUNCE_MS);
}

type ApiResult = {
  ok: boolean;
  code: string | null;
  data: Record<string, unknown> | null;
};

async function readApi(path: string, init?: RequestInit): Promise<ApiResult> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const data = (await res.json()) as Record<string, unknown>;
    const error = data.error as { code?: string } | undefined;
    const code = typeof error?.code === 'string' ? error.code : null;
    return { ok: res.ok && data.success !== false, code, data };
  } catch {
    return { ok: false, code: null, data: null };
  }
}

async function sendCustomer(
  method: 'POST' | 'PATCH',
  path: string,
  body: Record<string, unknown>,
): Promise<
  | { kind: 'ok' }
  | { kind: 'fail' }
  | { kind: 'duplicate'; message: string; existingCustomerId?: string }
> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      success?: boolean;
      error?: { code?: string; message?: string; existingCustomerId?: string };
    };
    if (res.status === 409 && data.error?.code === 'DUPLICATE_PHONE') {
      return {
        kind: 'duplicate',
        message: data.error.message ?? 'Já existe um cliente com esse número',
        existingCustomerId: data.error.existingCustomerId,
      };
    }
    if (!res.ok || data.success === false) return { kind: 'fail' };
    return { kind: 'ok' };
  } catch {
    return { kind: 'fail' };
  }
}

/** Envia o que mudou. Crédito e celular repetido marcam o item e a fila segue. */
export async function pushLocalChanges(
  customers: Customer[],
  transactions: Transaction[],
  onStatusFromServer: (patches: StatusPatch[]) => void,
  onCreditNeeded?: (transactionId: string) => void,
  onDuplicatePhone?: (notice: { id: string; message: string }) => void,
  onBalancesFromServer?: (patches: BalancePatch[]) => void,
  generation = syncGeneration,
  onTransactionRejected?: (notice: TransactionRejectionNotice) => void,
): Promise<void> {
  const patches: StatusPatch[] = [];
  const immediateBalances: BalancePatch[] = [];
  let transactionsChanged = false;

  for (const c of customers) {
    if (generation !== syncGeneration) return;
    const fp = fingerprintCustomer(c);
    if (blockedPhone.get(c.id) === fp) continue;
    const known = shadowCustomers.get(c.id);
    if (known === fp) continue;
    const body = toServerCustomerBody(c);
    const sent = await sendCustomer(
      known === undefined ? 'POST' : 'PATCH',
      known === undefined ? '/customers' : `/customers/${c.id}`,
      known === undefined ? body : { ...body, id: undefined },
    );
    if (generation !== syncGeneration) return;
    if (sent.kind === 'duplicate') {
      blockedPhone.set(c.id, fp);
      if (sent.existingCustomerId) {
        onDuplicatePhone?.({ id: sent.existingCustomerId, message: sent.message });
      }
      continue;
    }
    if (sent.kind === 'ok') {
      blockedPhone.delete(c.id);
      shadowCustomers.set(c.id, fp);
    }
  }

  // Clientes apagados localmente → soft delete no servidor
  const liveCustomerIds = new Set(customers.map((c) => c.id));
  for (const id of Array.from(shadowCustomers.keys())) {
    if (generation !== syncGeneration) return;
    if (!liveCustomerIds.has(id)) {
      const result = await jsonFetch(`/customers/${id}`, { method: 'DELETE' });
      if (result) {
        shadowCustomers.delete(id);
      }
    }
  }

  for (const t of transactions) {
    if (generation !== syncGeneration) return;
    const fp = fingerprintTransaction(t);
    if (waitingCredit.get(t.id) === fp) continue;
    const known = shadowTransactions.get(t.id);
    if (known === fp) continue;
    if (known === undefined && t.selectedDebtIds?.some((id) => transactions.some((debt) => debt.id === id) && !shadowTransactions.has(id))) continue;
    const payload = withCreditFlag(t);
    if (known === undefined) {
      const sent = await readApi('/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (generation !== syncGeneration) return;
      if (sent.code === 'CREDIT_CONFIRMATION_REQUIRED') {
        waitingCredit.set(t.id, fp);
        onCreditNeeded?.(t.id);
        continue;
      }
      if (t.selectedDebtIds?.length && sent.code && ['INACTIVE_CUSTOMER', 'ACCOUNT_CLOSED', 'ALREADY_EXISTS', 'VALIDATION_ERROR'].includes(sent.code)) {
        onTransactionRejected?.({ id: t.id, message: 'Não foi possível sincronizar o pagamento vinculado. Verifique o cliente e registre novamente.' });
        continue;
      }
      if (sent.code && installmentRejectionMessages[sent.code]) {
        onTransactionRejected?.({ id: t.id, message: installmentRejectionMessages[sent.code] });
        continue;
      }
      if (!sent.ok || !sent.data) continue;
      transactionsChanged = true;
      waitingCredit.delete(t.id);
      shadowTransactions.set(t.id, fp);
      const serverTx = sent.data.transaction as ServerTransaction | undefined;
      if (t.selectedDebtIds?.length && sent.data.balance != null) immediateBalances.push({ id: t.customerId, balance: Number(sent.data.balance) });
      if (serverTx && (serverTx.status !== t.status || t.pixPendingSync || t.selectedDebtIds?.length)) {
        patches.push({ id: t.id, status: serverTx.status, synced: true, ...(serverTx.allocations ? { allocations: serverTx.allocations.map((a) => ({ debtId: a.debtId, amount: Number(a.amount) })) } : {}) });
        shadowTransactions.set(t.id, fingerprintTransaction({ ...t, status: serverTx.status }));
      }
      continue;
    }
    const { isInstallmentSettlement: _isSettlementOnly, selected_debt_ids: _selectedDebts, ...patchablePayload } = payload;
    const result = await readApi(`/transactions/${t.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...patchablePayload, id: undefined, customer_id: undefined }),
    });
    if (generation !== syncGeneration) return;
    if (!result.ok || !result.data) {
      const message = result.code ? installmentRejectionMessages[result.code] : undefined;
      if (result.code && message) {
        const data = await jsonFetch('/transactions');
        const serverTransactions = data ? await readTransactionPages(data, () => generation === syncGeneration) : null;
        if (generation !== syncGeneration) return;
        const serverTransaction = serverTransactions?.find((item) => item.id === t.id);
        if (serverTransaction) {
          const restored = toClientTransaction(serverTransaction, t);
          shadowTransactions.set(t.id, fingerprintTransaction(restored));
          onTransactionRejected?.({ id: t.id, message, transaction: restored });
        } else {
          shadowTransactions.delete(t.id);
          onTransactionRejected?.({ id: t.id, message });
        }
      }
      continue;
    }
    if (result.data) {
      transactionsChanged = true;
      waitingCredit.delete(t.id);
      shadowTransactions.set(t.id, fp);
      const serverTx = result.data.transaction as ServerTransaction | undefined;
      if (serverTx && (serverTx.status !== t.status || t.pixPendingSync)) {
        patches.push({ id: t.id, status: serverTx.status, synced: true });
        shadowTransactions.set(t.id, fingerprintTransaction({ ...t, status: serverTx.status }));
      }
    }
  }

  const liveTransactionIds = new Set(transactions.map((t) => t.id));
  for (const id of Array.from(shadowTransactions.keys())) {
    if (generation !== syncGeneration) return;
    if (!liveTransactionIds.has(id)) {
      const result = await readApi(`/transactions/${id}`, { method: 'DELETE' });
      if (result.ok) {
        transactionsChanged = true;
        shadowTransactions.delete(id);
      } else if (result.code === 'DEBT_HAS_ALLOCATIONS') {
        const data = await jsonFetch('/transactions');
        const row = (data ? await readTransactionPages(data, () => generation === syncGeneration) : null)?.find((item) => item.id === id);
        if (generation !== syncGeneration) return;
        if (row) {
          const restored = toClientTransaction(row);
          shadowTransactions.set(id, fingerprintTransaction(restored));
          onTransactionRejected?.({ id, message: installmentRejectionMessages.DEBT_HAS_ALLOCATIONS, transaction: restored });
        }
      }
    }
  }

  if (generation === syncGeneration && immediateBalances.length > 0) onBalancesFromServer?.(immediateBalances);
  if (generation === syncGeneration && patches.length > 0) onStatusFromServer(patches);
  if (generation === syncGeneration && transactionsChanged) {
    const data = await jsonFetch('/customers');
    if (generation !== syncGeneration || !data || !Array.isArray(data.customers)) return;
    onBalancesFromServer?.(
      (data.customers as ServerCustomer[]).map((customer) => ({
        id: customer.id,
        balance: Number(customer.balance ?? 0),
      })),
    );
  }
}

/** Zera o estado de sync (logout). */
export function resetSyncState(): void {
  shadowCustomers = new Map();
  shadowTransactions = new Map();
  blockedPhone = new Map();
  waitingCredit = new Map();
  syncGeneration += 1;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
}

// ===== Inbox / Contraparte / Ações de aprovação =====

export async function fetchInbox(): Promise<InboxItem[]> {
  const data = await jsonFetch('/inbox');
  return data ? (data.items as InboxItem[]) : [];
}

export async function fetchCounterparts(): Promise<Counterpart[]> {
  const data = await jsonFetch('/counterpart');
  return data ? (data.counterparts as Counterpart[]) : [];
}

export interface CounterpartTransaction {
  id: string;
  type: Transaction['type'];
  status: Transaction['status'];
  deleted_at?: string | null;
  amount: string | number;
  description: string;
  occurred_at: string;
  due_date: string | null;
  payment_method: Transaction['paymentMethod'] | null;
  attachment: Transaction['attachment'] | null;
  created_by_user_id: string;
  applies_to_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

/** Histórico completo (todos os status) do meu relacionamento com um comerciante. */
export async function fetchCounterpartTransactions(
  customerId: string,
): Promise<CounterpartTransaction[]> {
  const data = await jsonFetch(`/counterpart/${customerId}/transactions`);
  return data ? (data.transactions as CounterpartTransaction[]) : [];
}

export interface CounterpartPaymentInput {
  amount: number;
  description: string;
  type?: 'PAYMENT' | 'ABATIMENTO' | 'REFUND';
  payment_method?: 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'COMPENSATION' | null;
  attachment?: { data: string; mimeType: string; name: string } | null;
  applies_to_transaction_id?: string | null;
}

/**
 * Eu (contraparte/devedor) registro um pagamento contra o comerciante que
 * me cadastrou. Nasce PENDING — o comerciante precisa aprovar, igual ao
 * fluxo já existente (só que na direção contrária).
 */
export async function createCounterpartPayment(
  customerId: string,
  input: CounterpartPaymentInput,
): Promise<boolean> {
  const result = await jsonFetch('/transactions', {
    method: 'POST',
    body: JSON.stringify({
      customer_id: customerId,
      type: input.type || 'PAYMENT',
      amount: input.amount,
      description: input.description,
      payment_method: input.payment_method ?? null,
      attachment: input.attachment ?? null,
      applies_to_transaction_id: input.applies_to_transaction_id ?? null,
    }),
  });
  return result !== null;
}

export async function approveTransaction(id: string, note?: string): Promise<boolean> {
  return (
    (await jsonFetch(`/transactions/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })) !== null
  );
}

export async function rejectTransaction(id: string, note?: string): Promise<boolean> {
  return (
    (await jsonFetch(`/transactions/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })) !== null
  );
}

export async function cancelTransaction(id: string): Promise<boolean> {
  const data = await jsonFetch(`/transactions/${id}/cancel`, { method: 'POST', body: '{}' });
  return Boolean(data?.success);
}

export interface CustomerSaveError {
  message: string;
  code?: string;
  existingCustomerId?: string;
  link_notice?: string;
}

export async function saveCustomerToServer(
  customer: Customer,
  editing: boolean,
  registrationFlow = false,
): Promise<CustomerSaveError | 'offline' | null> {
  const body = toServerCustomerBody(customer);
  const send = async (method: 'POST' | 'PATCH', path: string) => {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(registrationFlow ? { 'X-Registration-Flow': 'v1' } : {}) },
      body: JSON.stringify(body),
    });
    let data: {
      success?: boolean;
      link_notice?: string;
      error?: { message?: string; code?: string; existingCustomerId?: string };
    } | null = null;
    try {
      data = (await res.json()) as {
        success?: boolean;
        link_notice?: string;
        error?: { message?: string; code?: string; existingCustomerId?: string };
      };
    } catch {
      data = null;
    }
    return { res, data };
  };
  try {
    let { res, data } = await send(
      editing ? 'PATCH' : 'POST',
      editing ? `/customers/${customer.id}` : '/customers',
    );
    if (editing && res.status === 404) {
      ({ res, data } = await send('POST', '/customers'));
    }
    if (!res.ok || data?.success === false) {
      return {
        message: data?.error?.message || 'Não foi possível salvar o cliente.',
        code: data?.error?.code,
        existingCustomerId: data?.error?.existingCustomerId,
      };
    }
    shadowCustomers.set(customer.id, fingerprintCustomer(customer));
    if (data?.link_notice) {
      return { message: '', link_notice: data.link_notice };
    }
    return null;
  } catch {
    return 'offline';
  }
}

export async function resolveSplitParticipants(names: string[], eventId: string): Promise<{ customers?: Array<{ name: string; customer: Customer }>; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/customers/split-participants`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names, eventId }),
    });
    const data = await res.json() as { success?: boolean; customers?: Array<{ name: string; customer: Record<string, unknown> }>; error?: { message?: string } };
    if (!res.ok || data.success === false) return { error: data.error?.message || 'Não foi possível salvar os participantes.' };
    return { customers: data.customers?.map(({ name, customer }) => ({ name, customer: toClientCustomer({
      ...(customer as unknown as ServerCustomer),
      id: String(customer.id), name: String(customer.name), linked_user_id: customer.linked_user_id ? String(customer.linked_user_id) : null,
      is_active: customer.is_active !== false, phone: String(customer.phone ?? ''), email: customer.email ? String(customer.email) : null,
      pix_key: customer.pix_key ? String(customer.pix_key) : null, trusted: customer.trusted === true,
      overpayment_strategy: customer.overpayment_strategy === 'PROFIT' ? 'PROFIT' : 'RETURN', notes: [], score: null, created_at: new Date().toISOString(),
    }) })) };
  } catch {
    return { error: 'Verifique sua conexão e tente novamente.' };
  }
}

export async function updateCustomerActiveStatus(id: string, isActive: boolean): Promise<{ customer?: { id: string; isActive: boolean }; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/customers/${encodeURIComponent(id)}/status`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
    const data = await res.json() as { success?: boolean; customer?: { id: string; is_active: boolean }; error?: { message?: string } };
    if (!res.ok || data.success === false || !data.customer) return { error: data.error?.message || 'Não foi possível atualizar o status do cliente.' };
    return { customer: { id: data.customer.id, isActive: data.customer.is_active } };
  } catch {
    return { error: 'Verifique sua conexão e tente novamente.' };
  }
}

export async function confirmSplitAtomically(input: {
  eventId: string;
  event: { id: string; name: string; date: number; items: unknown[]; participants: unknown[]; isCompleted: boolean; ownerParticipating: boolean; splitDirty?: boolean };
  customers: Customer[];
  creates: Array<{ id: string; customerName: string; amount: number; description: string; dueDate: number | null }>;
  updates: Array<{ id: string; amount: number; description: string; dueDate: number | null }>;
  syncedTransactions: Transaction[];
}): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/customers/confirm-split`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: input.eventId,
        event: {
          id: input.event.id, name: input.event.name, date: input.event.date, items: input.event.items,
          participants: input.event.participants, ownerParticipating: input.event.ownerParticipating,
          isCompleted: input.event.isCompleted,
          splitDirty: input.event.splitDirty,
        },
        customers: input.customers.map(({ id, name }) => ({ id, name })),
        creates: input.creates, updates: input.updates,
      }),
    });
    const data = await res.json() as { success?: boolean; error?: { message?: string } };
    if (!res.ok || data.success === false) return data.error?.message || 'Não foi possível confirmar a divisão.';
    input.customers.forEach((customer) => shadowCustomers.set(customer.id, fingerprintCustomer(customer)));
    input.syncedTransactions.forEach((transaction) => shadowTransactions.set(transaction.id, fingerprintTransaction(transaction)));
    return null;
  } catch {
    return 'Verifique sua conexão e tente confirmar novamente.';
  }
}

export async function resendTransaction(id: string): Promise<boolean> {
  return (
    (await jsonFetch(`/transactions/${id}/resend`, {
      method: 'POST',
      body: JSON.stringify({}),
    })) !== null
  );
}

export interface ProfileUpdateInput {
  registration_data?: Customer['registrationData'];
  full_name?: string;
  phone?: string | null;
  address?: string | null;
  pix_key?: string | null;
  default_interest_rate?: number;
}

/**
 * Persiste os dados do perfil do próprio usuário no servidor. Sem isso,
 * users.phone/email nunca refletem o perfil real e o vínculo cliente↔usuário
 * (linkCustomer) nunca encontra correspondência — mesmo que outra pessoa
 * cadastre você certinho pelo telefone.
 */
export async function updateProfile(input: ProfileUpdateInput): Promise<boolean> {
  return (await jsonFetch('/users/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Registration-Flow': 'v1' }, body: JSON.stringify(input) })) !== null;
}

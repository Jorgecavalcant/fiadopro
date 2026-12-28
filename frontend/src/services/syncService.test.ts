import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  bootstrapSync,
  resetSyncState,
  schedulePush,
  pushLocalChanges,
  fetchInbox,
  fetchCounterpartTransactions,
  createCounterpartPayment,
  updateProfile,
} from './syncService';
import { Customer, Transaction } from '../types';
import { DATA_EPOCH_KEY, MIGRATED_FLAG } from './localBusinessCache';

// Ambiente node: stub de localStorage e fetch
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

const ok = (body: unknown) =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);

const localCustomer: Customer = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  name: 'Dyllan',
  phone: '62 99999-1234',
  createdAt: 1700000000000,
};

const localTx: Transaction = {
  id: 'bbbbbbbb-0000-4000-8000-000000000001',
  customerId: localCustomer.id,
  amount: 50,
  type: 'DEBT',
  description: 'fiado',
  timestamp: 1700000001000,
  status: 'CONFIRMED',
  eventId: 'evento-local-123',
};

const serverCustomer = {
  id: localCustomer.id,
  linked_user_id: 'user-dyllan',
  name: 'Dyllan',
  phone: '62 99999-1234',
  email: null,
  pix_key: null,
  trusted: false,
  overpayment_strategy: 'RETURN',
  notes: [],
  score: null,
  created_at: '2023-11-14T00:00:00.000Z',
};

const serverTx = {
  id: localTx.id,
  customer_id: localCustomer.id,
  type: 'DEBT',
  status: 'PENDING',
  amount: '50.00',
  description: 'fiado',
  occurred_at: '2023-11-14T00:00:01.000Z',
  due_date: null,
  payment_method: null,
  attachment: null,
  installment_number: null,
  total_installments: null,
  installment_group_id: null,
  interest_rate: null,
};

/** auth/me + customers + transactions (sem import). */
function mockPull(opts?: { dataEpoch?: string | null; customers?: unknown[]; transactions?: unknown[] }) {
  mockFetch.mockReturnValueOnce(
    ok({ success: true, user: { id: 'u1' }, dataEpoch: opts?.dataEpoch ?? null }),
  );
  mockFetch.mockReturnValueOnce(ok({ success: true, customers: opts?.customers ?? [] }));
  mockFetch.mockReturnValueOnce(ok({ success: true, transactions: opts?.transactions ?? [] }));
}

beforeEach(() => {
  store.clear();
  mockFetch.mockReset();
  resetSyncState();
});

describe('bootstrapSync', () => {
  it('carrega todas as páginas de transações antes de montar o estado', async () => {
    store.set(MIGRATED_FLAG, '1');
    mockFetch.mockReturnValueOnce(ok({ success: true, user: { id: 'u1' } }))
      .mockReturnValueOnce(ok({ success: true, customers: [serverCustomer] }))
      .mockReturnValueOnce(ok({ success: true, transactions: [serverTx], next_cursor: { time: '2026-01-01T12:00:00.123456Z', id: serverTx.id } }))
      .mockReturnValueOnce(ok({ success: true, transactions: [{ ...serverTx, id: 'cccccccc-0000-4000-8000-000000000002' }], next_cursor: null }));
    const result = await bootstrapSync([], []);
    expect(result.transactions).toHaveLength(2);
    expect(String(mockFetch.mock.calls[3][0])).toContain('cursor_time=');
  });
  it('mantém cache local se uma página posterior falhar', async () => {
    store.set(MIGRATED_FLAG, '1');
    mockFetch.mockReturnValueOnce(ok({ success: true, user: { id: 'u1' } }))
      .mockReturnValueOnce(ok({ success: true, customers: [serverCustomer] }))
      .mockReturnValueOnce(ok({ success: true, transactions: [serverTx], next_cursor: { time: '2026-01-01T12:00:00.123456Z', id: serverTx.id } }))
      .mockRejectedValueOnce(new Error('offline'));
    const result = await bootstrapSync([localCustomer], [localTx]);
    expect(result.online).toBe(false);
    expect(result.transactions).toEqual([localTx]);
  });
  it('cancela a migração local se o logout acontecer durante /auth/me', async () => {
    let resolveAuth: ((value: Response) => void) | undefined;
    let mayContinue = true;
    mockFetch.mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveAuth = resolve; }));

    const bootstrapping = bootstrapSync([localCustomer], [localTx], () => mayContinue);
    await Promise.resolve();
    mayContinue = false;
    resolveAuth?.(await ok({ success: true, user: { id: 'u1' }, dataEpoch: null }));

    const result = await bootstrapping;
    expect(result.online).toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(String(mockFetch.mock.calls[0][0])).toContain('/auth/me');
    expect(store.has(MIGRATED_FLAG)).toBe(false);
  });

  it('migra o legado uma única vez e puxa o estado do servidor', async () => {
    mockFetch
      .mockReturnValueOnce(ok({ success: true, user: { id: 'u1' }, dataEpoch: null })) // auth/me
      .mockReturnValueOnce(ok({ success: true, customersImported: 1, transactionsImported: 1 })) // import
      .mockReturnValueOnce(ok({ success: true, customers: [serverCustomer] }))
      .mockReturnValueOnce(ok({ success: true, transactions: [serverTx] }));

    const result = await bootstrapSync([localCustomer], [localTx]);

    expect(result.online).toBe(true);
    expect(result.cacheReset).toBe(false);
    expect(String(mockFetch.mock.calls[1][0])).toContain('/sync/import');
    // status do servidor vence; campos locais (eventId) são preservados
    expect(result.transactions[0].status).toBe('PENDING');
    expect(result.transactions[0].eventId).toBe('evento-local-123');
    expect(result.transactions[0].amount).toBe(50);
    expect(store.get(MIGRATED_FLAG)).toBe('1');
  });

  it('não repete a migração quando a flag já existe', async () => {
    store.set(MIGRATED_FLAG, '1');
    mockPull({ dataEpoch: null });

    await bootstrapSync([localCustomer], [localTx]);

    const urls = mockFetch.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('/sync/import'))).toBe(false);
  });

  it('offline: devolve o estado local sem quebrar (cache é fallback)', async () => {
    store.set(MIGRATED_FLAG, '1');
    mockFetch.mockRejectedValue(new Error('network down'));

    const result = await bootstrapSync([localCustomer], [localTx]);

    expect(result.online).toBe(false);
    expect(result.customers).toEqual([localCustomer]);
    expect(result.transactions).toEqual([localTx]);
  });

  it('epoch diferente: descarta cache local, não importa e não concatena só-locais', async () => {
    store.set(MIGRATED_FLAG, '1');
    store.set(DATA_EPOCH_KEY, 'epoch-antigo');
    const onlyLocal: Customer = {
      id: 'cccccccc-0000-4000-8000-000000000099',
      name: 'Só local',
      phone: '11999990000',
      createdAt: 1700000000000,
    };

    mockPull({
      dataEpoch: '2026-11-17T09:12:00Z',
      customers: [],
      transactions: [],
    });

    const result = await bootstrapSync([localCustomer, onlyLocal], [localTx]);

    expect(result.cacheReset).toBe(true);
    expect(result.customers).toEqual([]);
    expect(result.transactions).toEqual([]);
    expect(store.get(DATA_EPOCH_KEY)).toBe('2026-11-17T09:12:00Z');
    const urls = mockFetch.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('/sync/import'))).toBe(false);

    // Com o estado devolvido pelo bootstrap (vazio), o push não recria o descartado.
    const calls: string[] = [];
    mockFetch.mockImplementation(async (url: string) => {
      calls.push(String(url));
      return ok({ success: true });
    });
    vi.useFakeTimers();
    schedulePush(true, result.customers, result.transactions, () => {});
    await vi.advanceTimersByTimeAsync(4000);
    vi.useRealTimers();
    expect(calls.filter((u) => /\/customers\/?$/.test(u) || u.endsWith('/customers')).length).toBe(
      0,
    );
  });

  it('epoch igual: preserva cliente só-local pendente da sessão', async () => {
    store.set(MIGRATED_FLAG, '1');
    store.set(DATA_EPOCH_KEY, '2026-11-17T09:12:00Z');
    const onlyLocal: Customer = {
      id: 'cccccccc-0000-4000-8000-000000000099',
      name: 'Pendência real',
      phone: '11999990000',
      createdAt: 1700000000000,
    };

    mockPull({
      dataEpoch: '2026-11-17T09:12:00Z',
      customers: [serverCustomer],
      transactions: [],
    });

    const result = await bootstrapSync([localCustomer, onlyLocal], []);

    expect(result.cacheReset).toBe(false);
    expect(result.customers.map((c) => c.id).sort()).toEqual(
      [localCustomer.id, onlyLocal.id].sort(),
    );
  });

  it('cliente sem epoch local: trata como mismatch e descarta', async () => {
    store.set(MIGRATED_FLAG, '1');
    // sem DATA_EPOCH_KEY
    mockPull({ dataEpoch: '2026-11-17T09:12:00Z', customers: [], transactions: [] });

    const result = await bootstrapSync([localCustomer], [localTx]);

    expect(result.cacheReset).toBe(true);
    expect(result.customers).toEqual([]);
    expect(store.get(DATA_EPOCH_KEY)).toBe('2026-11-17T09:12:00Z');
  });

  it('sessão nova pode proibir importação e descarta qualquer dado local antes do pull', async () => {
    mockPull({ customers: [], transactions: [] });

    const result = await bootstrapSync([localCustomer], [localTx], () => true, { allowLegacyImport: false });

    expect(result.cacheReset).toBe(true);
    expect(result.customers).toEqual([]);
    expect(result.transactions).toEqual([]);
    expect(mockFetch.mock.calls.some(([url]) => String(url).includes('/sync/import'))).toBe(false);
  });
});

describe('fetchInbox', () => {
  it('devolve itens em sucesso e lista vazia em erro de rede', async () => {
    mockFetch.mockReturnValueOnce(ok({ success: true, items: [{ id: 't1' }] }));
    expect((await fetchInbox()).length).toBe(1);

    mockFetch.mockRejectedValueOnce(new Error('down'));
    expect(await fetchInbox()).toEqual([]);
  });
});

describe('payment installment synchronization', () => {
  it('persists the selected debt reference in the server request', async () => {
    const payment: Transaction = {
      id: 'bbbbbbbb-0000-4000-8000-000000000002',
      customerId: localCustomer.id,
      amount: 50,
      type: 'PAYMENT',
      description: 'Pagamento da parcela 2',
      timestamp: 1700000002000,
      status: 'CONFIRMED',
      installmentGroupId: 'cccccccc-0000-4000-8000-000000000001',
      installmentNumber: 2,
      appliesToTransactionId: 'dddddddd-0000-4000-8000-000000000002',
    };
    mockFetch.mockReturnValueOnce(
      ok({ success: true, transaction: { ...serverTx, status: 'CONFIRMED' } }),
    );

    await pushLocalChanges([], [payment], () => {});

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.installment_group_id).toBe(payment.installmentGroupId);
    expect(body.applies_to_transaction_id).toBe(payment.appliesToTransactionId);
  });

  it('removes an optimistic installment payment when the server rejects its stale balance', async () => {
    const payment: Transaction = {
      id: 'bbbbbbbb-0000-4000-8000-000000000003',
      customerId: localCustomer.id,
      amount: 50,
      type: 'PAYMENT',
      description: 'Pagamento da parcela',
      timestamp: 1700000002000,
      status: 'CONFIRMED',
      installmentGroupId: 'cccccccc-0000-4000-8000-000000000001',
      appliesToTransactionId: 'dddddddd-0000-4000-8000-000000000002',
    };
    const onRejected = vi.fn();
    mockFetch.mockReturnValueOnce(
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ error: { code: 'INSTALLMENT_ALREADY_PAID' } }),
      } as Response),
    );

    await pushLocalChanges([], [payment], () => {}, undefined, undefined, undefined, undefined, onRejected);

    expect(onRejected).toHaveBeenCalledWith({
      id: payment.id,
      message: 'Esta parcela já foi paga em outro aparelho. O lançamento local foi removido.',
    });
  });

  it('sends the settlement marker on POST but never on PATCH', async () => {
    const settlement: Transaction = {
      id: 'bbbbbbbb-0000-4000-8000-000000000004',
      customerId: localCustomer.id,
      amount: 100,
      type: 'PAYMENT',
      description: 'Quitação',
      timestamp: 1700000002000,
      status: 'CONFIRMED',
      installmentGroupId: 'cccccccc-0000-4000-8000-000000000001',
      isInstallmentSettlement: true,
    };
    mockFetch.mockReturnValueOnce(ok({ success: true, transaction: { ...serverTx, status: 'CONFIRMED' } }));
    await pushLocalChanges([], [settlement], () => {});
    expect(JSON.parse(mockFetch.mock.calls[0][1].body).isInstallmentSettlement).toBe(true);

    const existing: Transaction = {
      ...settlement,
      description: 'Quitação editada',
    };
    store.set(MIGRATED_FLAG, '1');
    mockPull({
      transactions: [{
        ...serverTx,
        id: settlement.id,
        customer_id: settlement.customerId,
        type: 'PAYMENT',
        status: 'CONFIRMED',
        amount: '100.00',
        description: settlement.description,
        installment_group_id: settlement.installmentGroupId,
      }],
    });
    await bootstrapSync([], [settlement]);
    mockFetch.mockReturnValueOnce(ok({ success: true, transaction: { ...serverTx, description: existing.description } }));
    await pushLocalChanges([], [existing], () => {});
    const patchCall = mockFetch.mock.calls.find(([url]) => String(url).includes(`/transactions/${settlement.id}`));
    const patchBody = JSON.parse(patchCall?.[1].body);
    expect(patchBody.description).toBe(existing.description);
    expect(patchBody).not.toHaveProperty('isInstallmentSettlement');
  });

  it('restores the server transaction when PATCH rejects an installment edit', async () => {
    store.set(MIGRATED_FLAG, '1');
    const serverPayment = {
      ...serverTx,
      id: 'bbbbbbbb-0000-4000-8000-000000000005',
      customer_id: localCustomer.id,
      type: 'PAYMENT' as const,
      status: 'CONFIRMED' as const,
      amount: '100.00',
      description: 'Pagamento da parcela',
      installment_group_id: 'cccccccc-0000-4000-8000-000000000001',
      installment_number: 1,
      total_installments: 1,
      applies_to_transaction_id: 'dddddddd-0000-4000-8000-000000000002',
    };
    mockPull({ transactions: [serverPayment] });
    await bootstrapSync([], []);
    const edited: Transaction = {
      id: serverPayment.id,
      customerId: localCustomer.id,
      amount: 120,
      type: 'PAYMENT',
      description: 'Pagamento editado',
      timestamp: 1700000002000,
      status: 'CONFIRMED',
      installmentGroupId: serverPayment.installment_group_id,
      installmentNumber: 1,
      totalInstallments: 1,
      appliesToTransactionId: serverPayment.applies_to_transaction_id,
    };
    mockFetch.mockReturnValueOnce(
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ success: false, error: { code: 'INSTALLMENT_PAYMENT_IMMUTABLE' } }),
      } as Response),
    );
    mockFetch.mockReturnValueOnce(ok({ success: true, transactions: [serverPayment] }));
    const onRejected = vi.fn();

    await pushLocalChanges([], [edited], () => {}, undefined, undefined, undefined, undefined, onRejected);

    expect(onRejected).toHaveBeenCalledWith(expect.objectContaining({
      id: edited.id,
      transaction: expect.objectContaining({ amount: 100, description: 'Pagamento da parcela' }),
    }));
  });
});

describe('fetchCounterpartTransactions', () => {
  it('busca o historico do relacionamento e devolve lista vazia em erro', async () => {
    mockFetch.mockReturnValueOnce(ok({ success: true, transactions: [{ id: 'tx1' }] }));
    const result = await fetchCounterpartTransactions('cust-1');
    expect(result.length).toBe(1);
    expect(mockFetch.mock.calls[0][0]).toContain('/counterpart/cust-1/transactions');

    mockFetch.mockRejectedValueOnce(new Error('down'));
    expect(await fetchCounterpartTransactions('cust-1')).toEqual([]);
  });
});

describe('createCounterpartPayment', () => {
  it('envia POST /transactions com type=PAYMENT por padrao e customer_id correto', async () => {
    mockFetch.mockReturnValueOnce(ok({ success: true, transaction: { id: 'tx-novo' } }));
    const okResult = await createCounterpartPayment('cust-1', { amount: 30, description: 'pix' });

    expect(okResult).toBe(true);
    expect(mockFetch.mock.calls[0][0]).toContain('/transactions');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.customer_id).toBe('cust-1');
    expect(body.type).toBe('PAYMENT');
    expect(body.amount).toBe(30);
  });

  it('devolve false em erro de rede (nunca quebra a UI)', async () => {
    mockFetch.mockRejectedValueOnce(new Error('down'));
    expect(await createCounterpartPayment('cust-1', { amount: 10, description: 'x' })).toBe(false);
  });
});

describe('updateProfile', () => {
  it('envia PATCH /users/me com os campos informados', async () => {
    mockFetch.mockReturnValueOnce(ok({ success: true, user: { id: 'u1' } }));
    const okResult = await updateProfile({
      full_name: 'Jorge',
      phone: '11999999999',
      pix_key: null,
    });

    expect(okResult).toBe(true);
    expect(mockFetch.mock.calls[0][0]).toContain('/users/me');
    expect(mockFetch.mock.calls[0][1].method).toBe('PATCH');
  });

  it('devolve false em erro de rede — chamador deve degradar graciosamente', async () => {
    mockFetch.mockRejectedValueOnce(new Error('down'));
    expect(await updateProfile({ phone: '11999999999' })).toBe(false);
  });
});

describe('fila Pix após reinício', () => {
  const pix: Transaction = { ...localTx, type: 'PAYMENT', paymentMethod: 'PIX', pixPendingSync: true, installmentGroupId: 'group', appliesToTransactionId: 'debt', creditConfirmed: true };
  it('preserva pagamento não enviado e o envia com referência e aceite de crédito', async () => {
    store.set(MIGRATED_FLAG, '1');
    mockPull({ customers: [serverCustomer] });
    const result = await bootstrapSync([localCustomer], [pix]);
    expect(result.transactions).toEqual([pix]);
    mockFetch.mockReset();
    mockFetch.mockReturnValueOnce(ok({ success: true, transaction: { id: pix.id, status: 'PENDING' } })).mockReturnValueOnce(ok({ success: true, customers: [] }));
    const patches = vi.fn();
    await pushLocalChanges(result.customers, result.transactions, patches);
    const body = JSON.parse(String(mockFetch.mock.calls[0][1].body));
    expect(body).toMatchObject({ id: pix.id, payment_method: 'PIX', applies_to_transaction_id: 'debt', confirmCredit: true });
    expect(patches).toHaveBeenCalledWith([{ id: pix.id, status: 'PENDING', synced: true }]);
  });
  it('não duplica pagamento já recebido pelo servidor e limpa marcador', async () => {
    store.set(MIGRATED_FLAG, '1');
    mockPull({ customers: [serverCustomer], transactions: [{ ...serverTx, type: 'PAYMENT', payment_method: 'PIX' }] });
    const result = await bootstrapSync([localCustomer], [pix]);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].pixPendingSync).toBeUndefined();
  });
  it('exclui Pix pendente da importação legada para aplicar validações normais', async () => {
    mockFetch.mockReturnValueOnce(ok({ success: true })).mockReturnValueOnce(ok({ success: true })).mockReturnValueOnce(ok({ success: true, customers: [serverCustomer] })).mockReturnValueOnce(ok({ success: true, transactions: [] }));
    const result = await bootstrapSync([localCustomer], [pix]);
    expect(JSON.parse(String(mockFetch.mock.calls[1][1].body)).transactions).toEqual([]);
    expect(result.transactions).toEqual([pix]);
  });
});

describe('fila de baixa vinculada após reinício', () => {
  it('envia cliente criado offline mesmo quando não há telefone', async () => {
    store.set(MIGRATED_FLAG, '1');
    const customer = { ...localCustomer, phone: '' };
    mockPull({ customers: [] });
    const result = await bootstrapSync([customer], []);
    mockFetch.mockReset();
    mockFetch.mockReturnValueOnce(ok({ success: true, customer: { id: customer.id } }));
    await pushLocalChanges(result.customers, [], () => {});
    expect(String(mockFetch.mock.calls[0][0])).toMatch(/\/customers$/);
    expect(JSON.parse(String(mockFetch.mock.calls[0][1].body))).toMatchObject({ id: customer.id, phone: '' });
  });
  it('aguarda a dívida local ser sincronizada antes de enviar a baixa', async () => {
    store.set(MIGRATED_FLAG, '1');
    const payment: Transaction = { ...localTx, id: 'cccccccc-0000-4000-8000-000000000001', type: 'PAYMENT', amount: 30, selectedDebtIds: [localTx.id], allocationPendingSync: true };
    mockPull({ customers: [serverCustomer] });
    const result = await bootstrapSync([localCustomer], [payment, localTx]);
    mockFetch.mockReset();
    mockFetch.mockReturnValueOnce(ok({ success: true, transaction: { ...serverTx, status: 'CONFIRMED' } }))
      .mockReturnValueOnce(ok({ success: true, customers: [] }));
    await pushLocalChanges(result.customers, result.transactions, () => {});
    const posts = mockFetch.mock.calls.filter(([url, init]) => String(url).endsWith('/transactions') && init?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String(posts[0][1].body)).id).toBe(localTx.id);
  });
  it('preserva a dívida e o pagamento pendentes, envia o vínculo e aceita a alocação do servidor', async () => {
    store.set(MIGRATED_FLAG, '1');
    const payment: Transaction = { ...localTx, id: 'cccccccc-0000-4000-8000-000000000001', type: 'PAYMENT', amount: 30, selectedDebtIds: [localTx.id], allocations: [{ debtId: localTx.id, amount: 30 }], allocationPendingSync: true };
    mockPull({ customers: [serverCustomer] });
    const result = await bootstrapSync([localCustomer], [localTx, payment]);
    expect(result.transactions.map((tx) => tx.id)).toEqual([localTx.id, payment.id]);
    mockFetch.mockReset();
    mockFetch.mockReturnValueOnce(ok({ success: true, transaction: { ...serverTx, status: 'CONFIRMED' } }))
      .mockReturnValueOnce(ok({ success: true, balance: 20, transaction: { id: payment.id, status: 'CONFIRMED', allocations: [{ debtId: localTx.id, amount: '30.00' }] } }))
      .mockReturnValueOnce(ok({ success: true, customers: [] }));
    const patches = vi.fn();
    const balances = vi.fn();
    await pushLocalChanges(result.customers, result.transactions, patches, undefined, undefined, balances);
    expect(JSON.parse(String(mockFetch.mock.calls[1][1].body)).selected_debt_ids).toEqual([localTx.id]);
    expect(patches).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: payment.id, allocations: [{ debtId: localTx.id, amount: 30 }] })]));
    expect(balances).toHaveBeenCalledWith([{ id: localCustomer.id, balance: 20 }]);
  });
});

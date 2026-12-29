import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Response } from 'express';

const queryMock = vi.fn();
const clientQueryMock = vi.fn();
const clientReleaseMock = vi.fn();
let lockedCustomerResult: unknown;
const dbClientMock = {
  query: (...args: unknown[]) => {
    const sql = String(args[0]);
    if (sql.includes('SELECT c.id, c.owner_user_id, c.linked_user_id')) {
      const result = queryMock(...args);
      if (result !== undefined) {
        return Promise.resolve(result).then((rows) => {
          lockedCustomerResult = rows;
          return rows;
        });
      }
      return Promise.resolve(lockedCustomerResult);
    }
    if (sql.includes('SELECT t.id, t.type, t.amount, t.customer_id')) return queryMock(...args);
    return clientQueryMock(...args);
  },
  release: clientReleaseMock,
};

vi.mock('../config/database.js', () => ({
  query: (...args: unknown[]) => {
    const result = queryMock(...args);
    if (String(args[0]).includes('SELECT c.id, c.owner_user_id, c.linked_user_id') && result !== undefined) {
      return Promise.resolve(result).then((rows) => {
        lockedCustomerResult = rows;
        return rows;
      });
    }
    return result;
  },
  getClient: async () => dbClientMock,
}));

import router, { CREDIT_CONFIRM_MESSAGE, TransactionSchema } from './transactions.js';

function fakeRes(): Response {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
}

function getRouteHandler(method: 'get' | 'post' | 'patch' | 'delete', path: string): any {
  const layer = (router as any).stack.find(
    (l: any) => l.route && l.route.path === path && l.route.methods[method],
  );
  if (!layer) throw new Error(`Rota nao encontrada: ${method.toUpperCase()} ${path}`);
  const routeLayer = layer.route.stack[layer.route.stack.length - 1];
  return routeLayer.handle;
}

const OWNER_ID = 'owner-1';
const LINKED_ID = 'linked-1';
const STRANGER_ID = 'stranger-1';
const CUSTOMER_ID = '11111111-1111-1111-1111-111111111111';

describe('transactions — GET / (dono e contraparte vinculada)', () => {
  const getHandler = getRouteHandler('get', '/');

  beforeEach(() => queryMock.mockReset());

  it('returns transactions for the linked counterpart customer only', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [{ id: 'tx-1' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ customer_id: CUSTOMER_ID, balance: '50.00' }], rowCount: 1 });
    const req: any = { user: { sub: LINKED_ID }, query: { customer_id: CUSTOMER_ID } };
    const res = fakeRes();

    await getHandler(req, res, vi.fn());

    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('c.linked_user_id = $1');
    expect(sql).toContain('c.deleted_at IS NULL');
    expect(sql).toContain('t.customer_id = $2');
    expect(params).toEqual([LINKED_ID, CUSTOMER_ID]);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      transactions: [{ id: 'tx-1' }],
      total: 1,
      balances: [{ customer_id: CUSTOMER_ID, balance: '50.00' }],
      next_cursor: null,
    });
  });
});

describe('transactions — GET /:id/events', () => {
  const eventsHandler = getRouteHandler('get', '/:id/events');

  beforeEach(() => queryMock.mockReset());

  it('hides events from counterpart after the customer relationship is deleted', async () => {
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const res = fakeRes();

    await eventsHandler({ params: { id: 'tx-1' }, user: { sub: LINKED_ID } }, res, vi.fn());

    expect(queryMock.mock.calls[0][0]).toContain('c.deleted_at IS NULL');
  });
});

describe('transactions — linked counterpart cannot edit or delete merchant entries', () => {
  beforeEach(() => {
    queryMock.mockReset();
    clientQueryMock.mockReset();
    clientReleaseMock.mockReset();
    lockedCustomerResult = undefined;
  });

  it('keeps PATCH and DELETE scoped to owner_user_id', async () => {
    const patch = getRouteHandler('patch', '/:id');
    const del = getRouteHandler('delete', '/:id');
    const res = fakeRes();
    const patchNext = vi.fn();
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    clientQueryMock.mockResolvedValueOnce({ rows: [] }); // BEGIN
    await patch(
      { params: { id: 'tx-1' }, user: { sub: LINKED_ID }, body: { description: 'alterado' } },
      res,
      patchNext,
    );
    expect(String(queryMock.mock.calls[0][0])).toContain('t.owner_user_id = $2');
    expect(patchNext.mock.calls[0][0].statusCode).toBe(404);

    queryMock.mockReset();
    const deleteNext = vi.fn();
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await del({ params: { id: 'tx-1' }, user: { sub: LINKED_ID } }, res, deleteNext);
    expect(queryMock.mock.calls[0][0]).toContain('owner_user_id = $2');
    expect(deleteNext.mock.calls[0][0].statusCode).toBe(404);
  });
});

describe('transactions — POST / (criação por dono e por contraparte vinculada)', () => {
  const postHandler = getRouteHandler('post', '/');

  beforeEach(() => {
    queryMock.mockReset();
    clientQueryMock.mockReset();
    clientReleaseMock.mockReset();
    lockedCustomerResult = undefined;
  });

  it('dono cria DEBT contra cliente vinculado → nasce PENDING, created_by = dono', async () => {
    queryMock
      .mockResolvedValueOnce({
        rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: LINKED_ID }],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'tx-1', status: 'PENDING', created_by_user_id: OWNER_ID }],
      });

    const req: any = {
      user: { sub: OWNER_ID },
      body: { customer_id: CUSTOMER_ID, type: 'DEBT', amount: 50, description: 'fiado' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const insertCall = queryMock.mock.calls[1];
    expect(insertCall[1]).toEqual(
      expect.arrayContaining([CUSTOMER_ID, OWNER_ID, OWNER_ID, 'DEBT', 'PENDING']),
    );
    expect(res.status).toHaveBeenCalledWith(201);
    expect(queryMock.mock.calls[1][0]).toContain('INSERT INTO transaction_events');
    expect(queryMock.mock.calls[1][0]).toContain("SELECT id, $19, 'CREATED' FROM inserted");
    expect(queryMock.mock.calls[1][1][18]).toBe(OWNER_ID);
  });

  it('contraparte vinculada cria PAYMENT contra si mesma → owner_user_id fica com o DONO, created_by = contraparte', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: LINKED_ID }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [{ balance: 100 }] })
      .mockResolvedValueOnce({
        rows: [{ id: 'tx-2', status: 'PENDING', created_by_user_id: LINKED_ID }],
      })
      .mockResolvedValueOnce({ rows: [] });

    const req: any = {
      user: { sub: LINKED_ID },
      body: { customer_id: CUSTOMER_ID, type: 'PAYMENT', amount: 30, description: 'pagamento pix' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const insertParams = clientQueryMock.mock.calls[3][1];
    // ordem: id, customer_id, owner_user_id, created_by_user_id, type, status, ...
    expect(insertParams[1]).toBe(CUSTOMER_ID);
    expect(insertParams[2]).toBe(OWNER_ID); // owner_user_id = dono real, NAO quem chamou
    expect(insertParams[3]).toBe(LINKED_ID); // created_by_user_id = quem criou de fato
    expect(insertParams[5]).toBe('PENDING');
  });

  it('contraparte vinculada NAO pode criar DEBT — 400', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: LINKED_ID }],
    });
    const req: any = {
      user: { sub: LINKED_ID },
      body: { customer_id: CUSTOMER_ID, type: 'DEBT', amount: 10, description: 'x' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].code).toBe('INVALID_TYPE_FOR_COUNTERPART');
  });

  it('contraparte vinculada só pode registrar pagamentos', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: LINKED_ID }],
    });
    const req: any = {
      user: { sub: LINKED_ID },
      body: { customer_id: CUSTOMER_ID, type: 'REFUND', amount: 10, description: 'x' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].code).toBe('INVALID_TYPE_FOR_COUNTERPART');
  });

  it('usuário que nao e dono nem vinculado → 404 (nao vaza existencia do cliente)', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: LINKED_ID }],
    });
    const req: any = {
      user: { sub: STRANGER_ID },
      body: { customer_id: CUSTOMER_ID, type: 'PAYMENT', amount: 10, description: 'x' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next.mock.calls[0][0].code).toBe('CUSTOMER_NOT_FOUND');
  });

  it('applies_to_transaction_id invalido (nao pertence ao mesmo cliente) → 400', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: LINKED_ID }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [] }) // referência fora do cliente
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
    const req: any = {
      user: { sub: LINKED_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 10,
        description: 'x',
        applies_to_transaction_id: '22222222-2222-2222-2222-222222222222',
      },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next.mock.calls[0][0].code).toBe('INVALID_REFERENCE');
    expect(clientReleaseMock).toHaveBeenCalledOnce();
  });

  it('recusa outro pagamento quando a parcela já foi coberta por pagamento direto', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({
        rows: [{ id: '33333333-3333-4333-8333-333333333333', amount: '50.00', installment_number: 1, installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'paid-1', amount: '50.00', applies_to_transaction_id: '33333333-3333-4333-8333-333333333333', installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 50,
        description: 'pagamento repetido',
        applies_to_transaction_id: '33333333-3333-4333-8333-333333333333',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
      },
    };
    const next = vi.fn();

    await postHandler(req, fakeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].code).toBe('INSTALLMENT_ALREADY_PAID');
    expect(clientQueryMock.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO transactions'))).toBe(false);
    expect(clientReleaseMock).toHaveBeenCalledOnce();
  });

  it('recusa pagamento direto acima do saldo restante da parcela', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({
        rows: [{ id: '33333333-3333-4333-8333-333333333333', amount: '100.00', installment_number: 1, installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'paid-1', amount: '80.00', applies_to_transaction_id: '33333333-3333-4333-8333-333333333333', installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({ rows: [] });
    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 50,
        description: 'valor maior que saldo da parcela',
        applies_to_transaction_id: '33333333-3333-4333-8333-333333333333',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
      },
    };
    const next = vi.fn();

    await postHandler(req, fakeRes(), next);

    expect(next.mock.calls[0][0].code).toBe('INSTALLMENT_AMOUNT_EXCEEDS_BALANCE');
    expect(clientQueryMock.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO transactions'))).toBe(false);
  });

  it('recusa pagamento depois de uma quitação registrada no grupo', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({
        rows: [{ id: '33333333-3333-4333-8333-333333333333', amount: '50.00', installment_number: 1, installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'settlement', amount: '50.00', installment_group_id: '44444444-4444-4444-8444-444444444444', applies_to_transaction_id: null }],
      })
      .mockResolvedValueOnce({ rows: [] });
    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 50,
        description: 'pagamento repetido após quitação',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
        applies_to_transaction_id: '33333333-3333-4333-8333-333333333333',
      },
    };
    const next = vi.fn();

    await postHandler(req, fakeRes(), next);

    expect(next.mock.calls[0][0].code).toBe('INSTALLMENT_ALREADY_PAID');
    expect(clientQueryMock.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO transactions'))).toBe(false);
  });

  it('grava uma quitação do grupo em um único PAYMENT dentro da transação', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({
        rows: [
          { id: 'debt-1', amount: '50.00', installment_number: 1, installment_group_id: '44444444-4444-4444-8444-444444444444' },
          { id: 'debt-2', amount: '50.00', installment_number: 2, installment_group_id: '44444444-4444-4444-8444-444444444444' },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 'payment-1', amount: '50.00', installment_group_id: '44444444-4444-4444-8444-444444444444', applies_to_transaction_id: null }],
      })
      .mockResolvedValueOnce({ rows: [] }) // sem lançamento anterior com o mesmo ID
      .mockResolvedValueOnce({ rows: [{ balance: '50.00' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'settlement-1', status: 'CONFIRMED' }] })
      .mockResolvedValueOnce({ rows: [] });
    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        id: '55555555-5555-4555-8555-555555555555',
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 50,
        description: 'Quitação do empréstimo',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
        isInstallmentSettlement: true,
      },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(clientQueryMock.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO transactions'))).toHaveLength(1);
    expect(clientQueryMock.mock.calls.some(([sql]) => sql === 'COMMIT')).toBe(true);
    expect(clientReleaseMock).toHaveBeenCalledOnce();
  });

  it('recusa pagamento selecionado que excede o saldo aberto mesmo com confirmação de crédito', async () => {
    const debtId = '55555555-5555-4555-8555-555555555555';
    queryMock
      .mockResolvedValueOnce({ rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }] })
      .mockResolvedValueOnce({ rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }] });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [{ id: CUSTOMER_ID }] }) // dono do cliente
      .mockResolvedValueOnce({ rows: [{ id: debtId, due_date: null, occurred_at: new Date() }] }) // dívidas selecionadas
      .mockResolvedValueOnce({ rows: [{ id: debtId, amount: '100.00', installment_number: null, installment_group_id: null, applies_to_transaction_id: null }] })
      .mockResolvedValueOnce({ rows: [] }) // pagamentos anteriores
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
    const next = vi.fn();

    await postHandler({
      user: { sub: OWNER_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 120,
        description: 'valor acima do fiado selecionado',
        selected_debt_ids: [debtId],
        confirmCredit: true,
      },
    } as any, fakeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 409,
      code: 'ALLOCATION_EXCEEDS_BALANCE',
      message: expect.stringContaining('saldo aberto'),
    }));
    expect(clientQueryMock.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO transactions'))).toBe(false);
    expect(clientReleaseMock).toHaveBeenCalledOnce();
  });

  it('retorna sucesso ao repetir a mesma quitação com o mesmo ID', async () => {
    const id = '55555555-5555-4555-8555-555555555555';
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({
        rows: [{ id: 'debt-1', amount: '100.00', installment_number: 1, installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          id,
          customer_id: CUSTOMER_ID,
          type: 'PAYMENT',
          amount: '100.00',
          installment_group_id: '44444444-4444-4444-8444-444444444444',
          applies_to_transaction_id: null,
        }],
      })
      .mockResolvedValueOnce({ rows: [] });
    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        id,
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 100,
        description: 'Quitação do empréstimo',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
        isInstallmentSettlement: true,
      },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(clientQueryMock.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO transactions'))).toBe(false);
    expect(clientQueryMock.mock.calls.some(([sql]) => sql === 'COMMIT')).toBe(true);
  });

  it('recusa quitação de grupo com valor menor que o saldo restante', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({
        rows: [{ id: 'debt-1', amount: '100.00', installment_number: 1, installment_group_id: '44444444-4444-4444-8444-444444444444' }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 80,
        description: 'quitação incompleta',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
        isInstallmentSettlement: true,
      },
    };
    const next = vi.fn();

    await postHandler(req, fakeRes(), next);

    expect(next.mock.calls[0][0].code).toBe('INVALID_SETTLEMENT_AMOUNT');
    expect(clientQueryMock.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO transactions'))).toBe(false);
  });

  it('pagamento maior que a dívida sem confirmação responde 409 em português', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [{ balance: 40 }] })
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    const req: any = {
      user: { sub: OWNER_ID },
      body: { customer_id: CUSTOMER_ID, type: 'PAYMENT', amount: 55, description: 'a maior' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(res.status).not.toHaveBeenCalled();
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('CREDIT_CONFIRMATION_REQUIRED');
    expect(err.message).toBe(CREDIT_CONFIRM_MESSAGE);
    expect(err.message).not.toMatch(/@|cpf|pix/i);
    const sqls = [...queryMock.mock.calls, ...clientQueryMock.mock.calls].map((call) => String(call[0]));
    expect(sqls.some((sql) => sql.includes('INSERT INTO transactions'))).toBe(false);
    const balanceSql = sqls.find((sql) => sql.includes('AS balance'));
    expect(balanceSql).toContain("WHEN type = 'REFUND' THEN amount");
    expect(balanceSql).not.toContain('ELSE -amount');
  });

  it('pagamento que vira crédito passa quando confirmCredit é true', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [{ balance: 40 }] })
      .mockResolvedValueOnce({
        rows: [{ id: 'tx-credit', status: 'CONFIRMED', created_by_user_id: OWNER_ID }],
      })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const req: any = {
      user: { sub: OWNER_ID },
      body: {
        customer_id: CUSTOMER_ID,
        type: 'PAYMENT',
        amount: 55,
        description: 'a maior confirmado',
        confirmCredit: true,
      },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    const insertSql = String(clientQueryMock.mock.calls[3][0]);
    expect(insertSql).toContain('INSERT INTO transactions');
  });

  it('pagamento igual à dívida não pede confirmação de crédito', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [{ balance: '30.00' }] })
      .mockResolvedValueOnce({
        rows: [{ id: 'tx-exato', status: 'CONFIRMED', created_by_user_id: OWNER_ID }],
      })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const req: any = {
      user: { sub: OWNER_ID },
      body: { customer_id: CUSTOMER_ID, type: 'PAYMENT', amount: 30, description: 'quitar' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await postHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('faz rollback antes de responder quando o ID do pagamento já existe com outro conteúdo', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: CUSTOMER_ID, owner_user_id: OWNER_ID, linked_user_id: null }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava do cliente
      .mockResolvedValueOnce({ rows: [{ balance: 50 }] })
      .mockResolvedValueOnce({ rows: [] }) // INSERT ignorado pelo ON CONFLICT
      .mockResolvedValueOnce({ rows: [{ type: 'PAYMENT', amount: '10', installment_group_id: null, applies_to_transaction_id: null }] })
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    let rolledBackBeforeNext = false;
    const next = vi.fn((_error: any) => {
      rolledBackBeforeNext = clientQueryMock.mock.calls.some(([sql]) => sql === 'ROLLBACK');
    });
    await postHandler({
      user: { sub: OWNER_ID },
      body: { id: '77777777-7777-4777-8777-777777777777', customer_id: CUSTOMER_ID, type: 'PAYMENT', amount: 20, description: 'colisão' },
    } as any, fakeRes(), next);

    expect(next.mock.calls[0]?.[0].code).toBe('ALREADY_EXISTS');
    expect(rolledBackBeforeNext).toBe(true);
  });

  it('valor zero ou negativo usa a frase em português', () => {
    const base = {
      customer_id: CUSTOMER_ID,
      type: 'DEBT' as const,
      description: 'fiado',
    };
    for (const amount of [0, -10]) {
      const parsed = TransactionSchema.safeParse({ ...base, amount });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]?.message).toBe('Informe um valor maior que zero');
      }
    }
  });
});

describe('transactions — approve/reject (bidirecional)', () => {
  beforeEach(() => queryMock.mockReset());

  it('dono aprova lancamento criado por ele mesmo contra o vinculado (fluxo original)', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ id: 'tx-1' }] }).mockResolvedValueOnce({ rows: [] });
    const approveHandler = getRouteHandler('post', '/:id/approve');
    const req: any = { params: { id: 'tx-1' }, user: { sub: LINKED_ID }, body: {} };
    const res = fakeRes();
    const next = vi.fn();

    await approveHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('created_by_user_id = t.owner_user_id AND c.linked_user_id = $2');
    expect(sql).toContain('INSERT INTO transaction_events');
    expect(params[1]).toBe(LINKED_ID);
    expect(params[2]).toBe('CONFIRMED');
    expect(params[3]).toBe('APPROVED');
  });

  it('dono aprova PAGAMENTO criado pela contraparte (fluxo reverso)', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ id: 'tx-2' }] }).mockResolvedValueOnce({ rows: [] });
    const approveHandler = getRouteHandler('post', '/:id/approve');
    const req: any = { params: { id: 'tx-2' }, user: { sub: OWNER_ID }, body: {} };
    const res = fakeRes();
    const next = vi.fn();

    await approveHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const [, params] = queryMock.mock.calls[0];
    expect(params[1]).toBe(OWNER_ID);
  });

  it('rejeitar: nenhum PENDING encontrado para o usuario → 404', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });
    const rejectHandler = getRouteHandler('post', '/:id/reject');
    const req: any = {
      params: { id: 'tx-3' },
      user: { sub: STRANGER_ID },
      body: { note: 'Motivo válido' },
    };
    const res = fakeRes();
    const next = vi.fn();

    await rejectHandler(req, res, next);

    expect(next.mock.calls[0][0].code).toBe('NOT_FOUND');
  });

  it('recusa sem motivo ou só com espaços é rejeitada antes de alterar o lançamento', async () => {
    const rejectHandler = getRouteHandler('post', '/:id/reject');
    for (const body of [{}, { note: '   ' }]) {
      queryMock.mockReset();
      const next = vi.fn();
      await rejectHandler(
        { params: { id: 'tx-5' }, user: { sub: LINKED_ID }, body } as any,
        fakeRes(),
        next,
      );
      expect(next.mock.calls[0][0].code).toBe('REJECTION_NOTE_REQUIRED');
      expect(queryMock).not.toHaveBeenCalled();
    }
  });

  it('recusa com motivo registra REJECTED com nota limpa e limite de 500 caracteres', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ id: 'tx-6' }] });
    const rejectHandler = getRouteHandler('post', '/:id/reject');
    const res = fakeRes();
    const next = vi.fn();
    await rejectHandler(
      {
        params: { id: 'tx-6' },
        user: { sub: LINKED_ID },
        body: { note: ' Motivo de teste ' },
      } as any,
      res,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(queryMock.mock.calls[0][0]).toContain('INSERT INTO transaction_events');
    expect(queryMock.mock.calls[0][1]).toEqual([
      'tx-6',
      LINKED_ID,
      'REJECTED',
      'REJECTED',
      'Motivo de teste',
    ]);
  });
});

describe('transactions — PATCH de metadado transitório', () => {
  beforeEach(() => {
    queryMock.mockReset();
    clientQueryMock.mockReset();
    clientReleaseMock.mockReset();
  });

  it('ignora o marcador de quitação, que não corresponde a uma coluna', async () => {
    queryMock
      .mockResolvedValueOnce({
        rows: [{ id: 'tx-1', type: 'PAYMENT', amount: '100.00', customer_id: CUSTOMER_ID, status: 'CONFIRMED', linked_user_id: null }],
      });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava cliente primeiro
      .mockResolvedValueOnce({ rows: [{ id: 'tx-1', description: 'Atualizado' }] })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT
    const patchHandler = getRouteHandler('patch', '/:id');
    const req: any = {
      params: { id: 'tx-1' },
      user: { sub: OWNER_ID },
      body: { description: 'Atualizado', isInstallmentSettlement: true },
    };
    const next = vi.fn();

    await patchHandler(req, fakeRes(), next);

    expect(next).not.toHaveBeenCalled();
    expect(String(clientQueryMock.mock.calls[2][0])).toContain('description =');
    expect(String(clientQueryMock.mock.calls[2][0])).not.toContain('isInstallmentSettlement');
  });

  it('recusa alterar valor ou vínculo de uma parcela já vinculada', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{
        id: 'tx-1',
        type: 'PAYMENT',
        amount: '100.00',
        customer_id: CUSTOMER_ID,
        status: 'CONFIRMED',
        installment_group_id: '44444444-4444-4444-8444-444444444444',
        applies_to_transaction_id: '33333333-3333-4333-8333-333333333333',
        linked_user_id: null,
      }],
    });
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // trava cliente primeiro
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
    const patchHandler = getRouteHandler('patch', '/:id');
    const req: any = {
      params: { id: 'tx-1' },
      user: { sub: OWNER_ID },
      body: {
        amount: 120,
        installment_group_id: '44444444-4444-4444-8444-444444444444',
        applies_to_transaction_id: '33333333-3333-4333-8333-333333333333',
      },
    };
    const next = vi.fn();

    await patchHandler(req, fakeRes(), next);

    expect(next.mock.calls[0][0].code).toBe('INSTALLMENT_PAYMENT_IMMUTABLE');
    expect(queryMock.mock.calls).toHaveLength(1);
  });
});

describe('transactions — GET /:id/events', () => {
  beforeEach(() => queryMock.mockReset());

  it('retorna eventos autorizados em ordem cronológica com só dados necessários', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ id: 'tx-history' }] }).mockResolvedValueOnce({
      rows: [
        {
          id: 'event-1',
          action: 'CREATED',
          actor_user_id: OWNER_ID,
          actor_name: 'Marina',
          created_at: '2026-11-30T12:14:00Z',
          note: null,
        },
        {
          id: 'event-2',
          action: 'REJECTED',
          actor_user_id: LINKED_ID,
          actor_name: 'Bia',
          created_at: '2026-11-30T13:02:00Z',
          note: 'Motivo fictício',
        },
      ],
    });
    const handler = getRouteHandler('get', '/:id/events');
    const res = fakeRes();
    await handler({ params: { id: 'tx-history' }, user: { sub: OWNER_ID } } as any, res, vi.fn());
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.events[0]).toEqual({
      id: 'event-1',
      type: 'CREATED',
      actor: { id: OWNER_ID, displayName: 'Marina' },
      occurredAt: '2026-11-30T12:14:00Z',
      note: null,
    });
    expect(payload.events.map((event: { type: string }) => event.type)).toEqual([
      'CREATED',
      'REJECTED',
    ]);
    expect(JSON.stringify(payload)).not.toMatch(/cpf|phone|pix|email|telefone/i);
    expect(String(queryMock.mock.calls[1][0])).toContain('ORDER BY e.created_at ASC, e.id ASC');
  });

  it('usuário estranho recebe 404 sem consultar eventos', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });
    const handler = getRouteHandler('get', '/:id/events');
    const next = vi.fn();
    await handler(
      { params: { id: 'tx-secret' }, user: { sub: STRANGER_ID } } as any,
      fakeRes(),
      next,
    );
    expect(next.mock.calls[0][0].statusCode).toBe(404);
    expect(queryMock).toHaveBeenCalledTimes(1);
  });
});

describe('transactions — DELETE preserves the approval trail', () => {
  beforeEach(() => queryMock.mockReset());

  it('archives the transaction and appends CANCELLED without deleting event rows', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ target_id: 'tx-archive', type: 'PAYMENT', has_linked_payment: false, id: 'tx-archive' }] });
    const handler = getRouteHandler('delete', '/:id');
    const next = vi.fn();
    await handler(
      { params: { id: 'tx-archive' }, user: { sub: OWNER_ID } } as any,
      fakeRes(),
      next,
    );
    expect(next).not.toHaveBeenCalled();
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain("UPDATE transactions SET status = 'CANCELLED', deleted_at = NOW()");
    expect(sql).toContain(
      'INSERT INTO transaction_events (transaction_id, actor_user_id, action, note)',
    );
    expect(sql).not.toContain('DELETE FROM transaction_events');
    expect(sql).not.toMatch(/DELETE\s+FROM\s+transactions/i);
  });

  it('blocks deleting a debt that still has an active linked payment', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ target_id: 'debt-1', type: 'DEBT', has_linked_payment: true, id: null }] });
    const handler = getRouteHandler('delete', '/:id');
    const next = vi.fn();

    await handler(
      { params: { id: 'debt-1' }, user: { sub: OWNER_ID } } as any,
      fakeRes(),
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 409,
      code: 'DEBT_HAS_LINKED_PAYMENTS',
      message: expect.stringContaining('pagamentos vinculados'),
    }));
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain('payment_allocations');
    expect(sql).toContain('applies_to_transaction_id');
  });
});

describe('transactions — resend (só quem criou de fato)', () => {
  beforeEach(() => queryMock.mockReset());

  it('resend usa created_by_user_id, nao owner_user_id — contraparte reenvia seu proprio pagamento recusado', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ id: 'tx-4' }] });
    const resendHandler = getRouteHandler('post', '/:id/resend');
    const req: any = { params: { id: 'tx-4' }, user: { sub: LINKED_ID } };
    const res = fakeRes();
    const next = vi.fn();

    await resendHandler(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const [sql, params] = queryMock.mock.calls[1];
    expect(sql).toContain('created_by_user_id = $2');
    expect(params[1]).toBe(LINKED_ID);
  });
});

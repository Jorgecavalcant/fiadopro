import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isDefinitiveEventError,
  isValidBillEvent,
  loadUserEvents,
  migrateUserEvents,
  migratedEventsKey,
  pendingEventsKey,
  reconcileServerEvents,
  savePendingEvents,
  clearPendingEvents,
  shouldCreateEvent,
} from './eventsService';
import type { BillEvent } from '../types';

const storage = new Map<string, string>();
const testStorage = {
  get length() { return storage.size; },
  key: (index: number) => [...storage.keys()][index] ?? null,
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
};
const event = (name = 'Jantar'): BillEvent => ({
  id: '11111111-1111-4111-8111-111111111111', name, date: 1,
  items: [{ id: 'i1', name: 'Prato', price: 10 }],
  participants: [{ id: 'p1', name: 'Ana', itemIds: ['i1'] }],
  isCompleted: false, ownerParticipating: false,
});
const response = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
}) as Response;

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', testStorage);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('fila de eventos', () => {
  it('remove filas offline de todos os usuários durante o logout', () => {
    storage.set('fiado_pro_events_pending_u1', '[dados]');
    storage.set('fiado_pro_events_deletes_u2', '[ids]');
    storage.set('fiado_pro_events_migrated_u1', '1');

    clearPendingEvents();

    expect(storage.has('fiado_pro_events_pending_u1')).toBe(false);
    expect(storage.has('fiado_pro_events_deletes_u2')).toBe(false);
    expect(storage.get('fiado_pro_events_migrated_u1')).toBe('1');
  });

  it('descarta rascunho inválido da fila sem tentar enviá-lo', async () => {
    storage.set(pendingEventsKey('u1'), JSON.stringify([{ ...event(), items: [{ id: 'i1', name: '', price: 1 }] }]));
    const fetchMock = vi.fn().mockResolvedValue(response(200, { success: true, events: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(migrateUserEvents('u1', [])).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined();
    expect(storage.has(pendingEventsKey('u1'))).toBe(false);
    expect(storage.get(migratedEventsKey('u1'))).toBe('1');
    expect(reconcileServerEvents([], [event('versão nova')])[0].name).toBe('versão nova');
  });

  it('remove rascunhos inválidos antigos da fila quando a versão mais nova existe no servidor', async () => {
    const invalid = { ...event('rascunho antigo'), items: [{ id: 'i1', name: '', price: 1 }] };
    storage.set(pendingEventsKey('u1'), JSON.stringify([invalid]));
    storage.set(migratedEventsKey('u1'), '1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(200, { success: true, events: [event('versão do servidor')] })));

    await expect(loadUserEvents('u1', [])).resolves.toEqual([event('versão do servidor')]);
    expect(storage.has(pendingEventsKey('u1'))).toBe(false);
  });

  it('não grava eventos inválidos na fila de sincronização', () => {
    const invalid = { ...event(), items: [{ id: 'i1', name: '', price: 1 }] };
    savePendingEvents('u1', [invalid]);
    expect(storage.has(pendingEventsKey('u1'))).toBe(false);
  });

  it('atualiza evento salvo depois de uma edição inválida; cria só rascunho novo', () => {
    const invalidNewEvents = new Set(['new-event']);
    expect(shouldCreateEvent('existing-event', false, invalidNewEvents)).toBe(false);
    expect(shouldCreateEvent('new-event', false, invalidNewEvents)).toBe(true);
    expect(shouldCreateEvent('new-event', true, new Set())).toBe(true);
  });

  it('remove da fila um erro 4xx definitivo, sem reenvio em aberturas futuras', async () => {
    savePendingEvents('u1', [event()]);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { success: true, events: [] }))
      .mockResolvedValueOnce(response(400, { success: false, error: { message: 'evento inválido' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(migrateUserEvents('u1', [])).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(storage.has(pendingEventsKey('u1'))).toBe(false);
    await expect(migrateUserEvents('u1', [])).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('preserva a fila quando a falha é de rede', async () => {
    savePendingEvents('u1', [event()]);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(migrateUserEvents('u1', [])).resolves.toBe(false);
    expect(JSON.parse(storage.get(pendingEventsKey('u1'))!)).toHaveLength(1);
  });

  it('não recria uma fila depois que o logout desativa a persistência pendente', async () => {
    savePendingEvents('u1', [event()]);
    let resolveFetch: ((value: Response) => void) | undefined;
    let mayPersist = true;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve; })));

    const flushing = migrateUserEvents('u1', [], () => mayPersist);
    await Promise.resolve();
    storage.delete(pendingEventsKey('u1'));
    mayPersist = false;
    resolveFetch?.(response(503, { success: false }));

    await expect(flushing).resolves.toBe(false);
    expect(storage.has(pendingEventsKey('u1'))).toBe(false);
  });

  it('interrompe a migração após cancelar enquanto a leitura remota aguarda', async () => {
    savePendingEvents('u1', [event()]);
    let resolveFetch: ((value: Response) => void) | undefined;
    let mayPersist = true;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve; }));
    vi.stubGlobal('fetch', fetchMock);

    const flushing = migrateUserEvents('u1', [], () => mayPersist);
    await Promise.resolve();
    mayPersist = false;
    resolveFetch?.(response(200, { success: true, events: [] }));

    await expect(flushing).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('interrompe o bootstrap dos eventos se a sessão mudar durante a leitura', async () => {
    let resolveFetch: ((value: Response) => void) | undefined;
    let mayContinue = true;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve; }));
    vi.stubGlobal('fetch', fetchMock);

    const loading = loadUserEvents('u1', [], () => mayContinue);
    await Promise.resolve();
    mayContinue = false;
    resolveFetch?.(response(200, { success: true, events: [] }));

    await expect(loading).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('não envia update de fallback após cancelar um create em conflito', async () => {
    savePendingEvents('u1', [event()]);
    let resolveCreate: ((value: Response) => void) | undefined;
    let mayPersist = true;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { success: true, events: [] }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveCreate = resolve; }));
    vi.stubGlobal('fetch', fetchMock);

    const flushing = migrateUserEvents('u1', [], () => mayPersist);
    for (let attempt = 0; attempt < 5 && !resolveCreate; attempt += 1) await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    mayPersist = false;
    resolveCreate?.(response(409, { success: false, error: { message: 'exists' } }));

    await expect(flushing).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('não descarta fila por sessão expirada ou limite temporário', async () => {
    savePendingEvents('u1', [event()]);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { success: true, events: [] }))
      .mockResolvedValueOnce(response(401, { success: false, error: { message: 'sessão expirada' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(migrateUserEvents('u1', [])).resolves.toBe(false);
    expect(JSON.parse(storage.get(pendingEventsKey('u1'))!)).toHaveLength(1);
  });

  it('valida nome do evento e itens antes do envio', () => {
    expect(isValidBillEvent({ ...event(), items: [{ id: 'i1', name: '', price: 1 }] })).toBe(false);
    expect(isValidBillEvent(event())).toBe(true);
    expect(isDefinitiveEventError(new Error('HTTP 400: inválido'))).toBe(true);
    expect(isDefinitiveEventError(new Error('Falha de conexão'))).toBe(false);
  });

  it('prefere a versão mais nova do servidor para o mesmo evento', () => {
    expect(reconcileServerEvents([event('rascunho local')], [event('versão do servidor')])[0].name).toBe('versão do servidor');
  });

  it('envia uma edição pendente por PUT mesmo quando o evento já existe no servidor', async () => {
    const edited = event('edição offline');
    storage.set(migratedEventsKey('u1'), '1');
    savePendingEvents('u1', [edited]);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { success: true, events: [event('versão antiga')] }))
      .mockResolvedValueOnce(response(200, { success: true, event: edited }))
      .mockResolvedValueOnce(response(200, { success: true, events: [edited] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(migrateUserEvents('u1', [])).resolves.toBe(true);

    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual(edited);
    expect(storage.has(pendingEventsKey('u1'))).toBe(false);
  });

  it('não ressuscita evento apenas local depois da migração concluída', async () => {
    const cachedOnly = event('apagado em outro aparelho');
    storage.set(migratedEventsKey('u1'), '1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(200, { success: true, events: [] })));

    await expect(loadUserEvents('u1', [cachedOnly])).resolves.toEqual([]);
  });

  it('divide importação inicial em lotes dentro do limite da API', async () => {
    const events = Array.from({ length: 201 }, (_, index) => ({
      ...event(`Evento ${index + 1}`),
      id: `11111111-1111-4111-8111-${String(index + 1).padStart(12, '0')}`,
    }));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { success: true, events: [] }))
      .mockResolvedValueOnce(response(200, { success: true, imported: 200 }))
      .mockResolvedValueOnce(response(200, { success: true, imported: 1 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(migrateUserEvents('u1', events)).resolves.toBe(true);

    const imports = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/events/import'));
    expect(imports).toHaveLength(2);
    expect(JSON.parse(String(imports[0][1]?.body)).events).toHaveLength(200);
    expect(JSON.parse(String(imports[1][1]?.body)).events).toHaveLength(1);
    expect(storage.get(migratedEventsKey('u1'))).toBe('1');
  });
});

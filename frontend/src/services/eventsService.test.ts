import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadUserEvents, migrateUserEvents, migratedEventsKey, pendingEventsKey } from './eventsService';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});
const event = { id: 'e1', name: 'Teste', date: 1, items: [], participants: [], isCompleted: false, ownerParticipating: true };
beforeEach(() => { store.clear(); vi.restoreAllMocks(); });

describe('migração de eventos por usuário', () => {
  it('importa somente uma vez por usuário', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, imported: 1 }) });
    vi.stubGlobal('fetch', fetchMock);
    await migrateUserEvents('u1', [event]);
    await migrateUserEvents('u1', [event]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.get(migratedEventsKey('u1'))).toBe('1');
  });
  it('preserva falha no logout e tenta no login seguinte da mesma conta', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, imported: 1 }) });
    vi.stubGlobal('fetch', fetchMock);
    expect(await migrateUserEvents('u1', [event])).toBe(false);
    expect(JSON.parse(store.get(pendingEventsKey('u1')) || '[]')).toEqual([event]);
    await migrateUserEvents('u2', []);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await migrateUserEvents('u1', []);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.has(pendingEventsKey('u1'))).toBe(false);
  });
  it('depois do login importa antes do GET e usa a lista da API', async () => {
    const remote = { ...event, id: 'server-event' };
    const calls: string[] = [];
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: RequestInit = {}) => {
      calls.push(init.method === 'POST' ? 'import' : 'list');
      return { ok: true, json: async () => init.method === 'POST' ? { success: true, imported: 1 } : { success: true, events: [remote] } };
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadUserEvents('u1', [event])).resolves.toEqual([remote]);
    expect(calls).toEqual(['import', 'list']);
  });
  it('não envia evento pendente de uma conta ao entrar em outra', async () => {
    store.set(pendingEventsKey('u1'), JSON.stringify([event]));
    store.set(migratedEventsKey('u2'), '1');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, events: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadUserEvents('u2', [])).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/events');
  });
});

import type { BillEvent } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
export const migratedEventsKey = (userId: string) => `fiado_pro_events_migrated_${userId}`;
export const pendingEventsKey = (userId: string) => `fiado_pro_events_pending_${userId}`;
export const pendingEventDeletesKey = (userId: string) => `fiado_pro_events_deletes_${userId}`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
    signal: controller.signal,
  });
  const data = (await response.json()) as { success?: boolean; error?: { message?: string } } & T;
  if (!response.ok || data.success === false) throw new Error(data.error?.message || 'Falha ao salvar evento');
  return data;
  } finally {
    clearTimeout(timeout);
  }
}

export const listEvents = async (): Promise<BillEvent[]> => {
  const data = await request<{ events: BillEvent[] }>('/events');
  return data.events;
};
export async function loadUserEvents(userId: string, localEvents: BillEvent[]): Promise<BillEvent[]> {
  const migrated = await migrateUserEvents(userId, localEvents);
  await flushPendingEventDeletes(userId);
  const serverEvents = await listEvents();
  if (migrated) return serverEvents;
  const merged = new Map(localEvents.map((event) => [event.id, event]));
  serverEvents.forEach((event) => merged.set(event.id, event));
  return [...merged.values()];
}
export const createEvent = (event: BillEvent) => request<{ event: BillEvent }>('/events', { method: 'POST', body: JSON.stringify(event) });
export const updateEvent = (event: BillEvent) => request<{ event: BillEvent }>(`/events/${encodeURIComponent(event.id)}`, { method: 'PUT', body: JSON.stringify(event) });
export const deleteEvent = (id: string) => request<{ success: boolean }>(`/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const importEvents = (events: BillEvent[]) => request<{ imported: number }>('/events/import', { method: 'POST', body: JSON.stringify({ events }) });

export function readPendingEvents(userId: string): BillEvent[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(pendingEventsKey(userId)) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
export function savePendingEvents(userId: string, events: BillEvent[]): void {
  localStorage.setItem(pendingEventsKey(userId), JSON.stringify(events));
}
export async function flushPendingEventDeletes(userId: string): Promise<void> {
  let ids: string[] = [];
  try { ids = JSON.parse(localStorage.getItem(pendingEventDeletesKey(userId)) || '[]'); } catch { return; }
  for (const id of ids) await deleteEvent(id);
  localStorage.removeItem(pendingEventDeletesKey(userId));
}
export function savePendingEventDelete(userId: string, id: string): void {
  let ids: string[] = [];
  try { ids = JSON.parse(localStorage.getItem(pendingEventDeletesKey(userId)) || '[]'); } catch { /* reset */ }
  if (!ids.includes(id)) ids.push(id);
  localStorage.setItem(pendingEventDeletesKey(userId), JSON.stringify(ids));
}

/** Importa uma única vez por usuário. Em falha/offline conserva a fila isolada por conta. */
export async function migrateUserEvents(userId: string, localEvents: BillEvent[]): Promise<boolean> {
  const flag = migratedEventsKey(userId);
  const pending = readPendingEvents(userId);
  const shouldImport = !localStorage.getItem(flag) || pending.length > 0;
  if (!shouldImport) return true;
  const merged = new Map<string, BillEvent>();
  [...localEvents, ...pending].forEach((event) => merged.set(event.id, event));
  const events = [...merged.values()];
  if (events.length > 0) {
    try {
      if (localStorage.getItem(flag)) {
        for (const event of events) {
          try { await updateEvent(event); }
          catch { await createEvent(event); }
        }
      } else {
        await importEvents(events);
      }
    } catch {
      savePendingEvents(userId, events);
      return false;
    }
  }
  localStorage.setItem(flag, '1');
  localStorage.removeItem(pendingEventsKey(userId));
  return true;
}

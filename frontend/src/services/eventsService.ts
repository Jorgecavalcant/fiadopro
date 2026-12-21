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
  if (!response.ok || data.success === false) {
    throw new Error(`HTTP ${response.status}: ${data.error?.message || 'Falha ao salvar evento'}`);
  }
  return data;
  } finally {
    clearTimeout(timeout);
  }
}

export function isDefinitiveEventError(error: unknown): boolean {
  // 400 é validação definitiva; 401/403/404/409/429 podem ser sessão, plano,
  // corrida de criação ou limite temporário e precisam permanecer na fila.
  return error instanceof Error && /^HTTP 400:/.test(error.message);
}

export function isValidBillEvent(event: BillEvent): boolean {
  const hasOnlyKeys = (value: object, allowed: string[]) => Object.keys(value).every((key) => allowed.includes(key));
  if (!event || typeof event !== 'object' || !hasOnlyKeys(event, ['id', 'name', 'date', 'items', 'participants', 'isCompleted', 'ownerParticipating', 'splitDirty'])) return false;
  return typeof event.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event.id) &&
    typeof event.name === 'string' && event.name.trim().length > 0 && event.name.length <= 255 &&
    Number.isFinite(event.date) && Math.abs(event.date) <= 8.64e15 && Array.isArray(event.items) && event.items.length <= 500 &&
    event.items.every((item) => Boolean(item) && typeof item === 'object' && hasOnlyKeys(item, ['id', 'name', 'price', 'quantity', 'unitPrice']) &&
      typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 100 &&
      typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 255 &&
      Number.isFinite(item.price) && item.price >= 0 &&
      (item.quantity === undefined || (Number.isFinite(item.quantity) && item.quantity >= 0)) &&
      (item.unitPrice === undefined || (Number.isFinite(item.unitPrice) && item.unitPrice >= 0))) &&
    Array.isArray(event.participants) && event.participants.length <= 500 &&
    event.participants.every((participant) => Boolean(participant) && typeof participant === 'object' && hasOnlyKeys(participant, ['id', 'name', 'itemIds', 'isOwner']) &&
      typeof participant.id === 'string' && participant.id.length > 0 && participant.id.length <= 100 &&
      typeof participant.name === 'string' && participant.name.length <= 255 && Array.isArray(participant.itemIds) && participant.itemIds.length <= 500 &&
      participant.itemIds.every((id) => typeof id === 'string' && id.length <= 100) &&
      (participant.isOwner === undefined || typeof participant.isOwner === 'boolean')) &&
    typeof event.isCompleted === 'boolean' && typeof event.ownerParticipating === 'boolean' &&
    (event.splitDirty === undefined || typeof event.splitDirty === 'boolean');
}

export function shouldCreateEvent(
  eventId: string,
  isNew: boolean,
  invalidNewEventIds: ReadonlySet<string>,
): boolean {
  return isNew || invalidNewEventIds.has(eventId);
}

export const listEvents = async (): Promise<BillEvent[]> => {
  const data = await request<{ events: BillEvent[] }>('/events');
  return data.events;
};
export async function loadUserEvents(
  userId: string,
  localEvents: BillEvent[],
  mayContinue: () => boolean = () => true,
): Promise<BillEvent[]> {
  const migrated = await migrateUserEvents(userId, localEvents, mayContinue);
  if (!mayContinue()) return [];
  await flushPendingEventDeletes(userId, mayContinue);
  if (!mayContinue()) return [];
  const serverEvents = await listEvents();
  if (!mayContinue()) return [];
  const pending = readPendingEvents(userId).filter(isValidBillEvent);
  return migrated
    ? reconcileServerEvents([], serverEvents)
    : reconcileServerEvents([...localEvents.filter(isValidBillEvent), ...pending], serverEvents);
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
  const valid = events.filter(isValidBillEvent);
  if (valid.length === 0) {
    localStorage.removeItem(pendingEventsKey(userId));
    return;
  }
  localStorage.setItem(pendingEventsKey(userId), JSON.stringify(valid));
}

/** Removes offline event payloads from this device during logout. */
export function clearPendingEvents(): void {
  const pendingPrefixes = ['fiado_pro_events_pending_', 'fiado_pro_events_deletes_'];
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key && pendingPrefixes.some((prefix) => key.startsWith(prefix))) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage can be unavailable; logout must continue regardless.
  }
}
export async function flushPendingEventDeletes(
  userId: string,
  mayContinue: () => boolean = () => true,
): Promise<void> {
  let ids: string[] = [];
  try { ids = JSON.parse(localStorage.getItem(pendingEventDeletesKey(userId)) || '[]'); } catch { return; }
  for (const id of ids) {
    if (!mayContinue()) return;
    await deleteEvent(id);
  }
  if (!mayContinue()) return;
  localStorage.removeItem(pendingEventDeletesKey(userId));
}
export function savePendingEventDelete(userId: string, id: string): void {
  let ids: string[] = [];
  try { ids = JSON.parse(localStorage.getItem(pendingEventDeletesKey(userId)) || '[]'); } catch { /* reset */ }
  if (!ids.includes(id)) ids.push(id);
  localStorage.setItem(pendingEventDeletesKey(userId), JSON.stringify(ids));
}

/** Importa uma única vez por usuário. Em falha/offline conserva a fila isolada por conta. */
export async function migrateUserEvents(
  userId: string,
  localEvents: BillEvent[],
  mayPersistPending: () => boolean = () => true,
): Promise<boolean> {
  const flag = migratedEventsKey(userId);
  const alreadyMigrated = Boolean(localStorage.getItem(flag));
  const pending = readPendingEvents(userId);
  const shouldImport = !alreadyMigrated || pending.length > 0;
  if (!shouldImport) return true;
  const pendingById = new Map(pending.filter(isValidBillEvent).map((event) => [event.id, event]));
  const initialImport = alreadyMigrated
    ? []
    : [...new Map(localEvents.filter(isValidBillEvent).filter((event) => !pendingById.has(event.id)).map((event) => [event.id, event])).values()];
  if (!mayPersistPending()) return false;
  const serverEvents = await listEvents().catch(() => null);
  if (!mayPersistPending()) return false;
  if (!serverEvents) {
    if (mayPersistPending()) savePendingEvents(userId, [...pendingById.values(), ...initialImport]);
    return false;
  }

  const serverIds = new Set(serverEvents.map((event) => event.id));
  const retry: BillEvent[] = [];
  for (const event of pendingById.values()) {
    if (!mayPersistPending()) return false;
    try {
      if (serverIds.has(event.id)) await updateEvent(event);
      else {
        try {
          await createEvent(event);
        } catch (error) {
          if (!(error instanceof Error) || !/^HTTP 409:/.test(error.message)) throw error;
          if (!mayPersistPending()) return false;
          await updateEvent(event);
        }
      }
    } catch (error) {
      if (!isDefinitiveEventError(error)) retry.push(event);
    }
  }

  const newEvents = initialImport.filter((event) => !serverIds.has(event.id));
  for (let offset = 0; offset < newEvents.length; offset += 200) {
    if (!mayPersistPending()) return false;
    const batch = newEvents.slice(offset, offset + 200);
    try { await importEvents(batch); }
    catch (error) { if (!isDefinitiveEventError(error)) retry.push(...batch); }
  }

  if (!mayPersistPending()) return false;
  localStorage.setItem(flag, '1');
  if (mayPersistPending()) {
    if (retry.length > 0) savePendingEvents(userId, retry);
    else localStorage.removeItem(pendingEventsKey(userId));
  }
  return retry.length === 0;
}

export function reconcileServerEvents(localEvents: BillEvent[], serverEvents: BillEvent[]): BillEvent[] {
  const local = new Map(localEvents.filter((event) => event && typeof event.id === 'string').map((event) => [event.id, event]));
  for (const event of serverEvents) local.set(event.id, event);
  return [...local.values()];
}

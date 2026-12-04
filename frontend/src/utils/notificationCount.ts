import type { InboxItem, SentPendingItem } from '../services/syncService';

export function countUnreadNotifications(inbox: InboxItem[], sent: SentPendingItem[]): number {
  const inboxIds = new Set(inbox.map((item) => item.id));
  return (
    inbox.filter((item) => !item.is_read).length +
    sent.filter(
      (item) =>
        item.status === 'PENDING' &&
        item.linked &&
        !item.is_read &&
        !inboxIds.has(item.id),
    ).length
  );
}

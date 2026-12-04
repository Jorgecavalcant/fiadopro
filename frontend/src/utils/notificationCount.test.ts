import { describe, expect, it } from 'vitest';
import type { InboxItem, SentPendingItem } from '../services/syncService';
import { countUnreadNotifications } from './notificationCount';

const inboxItem = (id: string, is_read: boolean) => ({ id, is_read }) as InboxItem;
const sentItem = (id: string, is_read: boolean, status: string, linked = true) =>
  ({ id, is_read, status, linked }) as SentPendingItem;

describe('countUnreadNotifications', () => {
  it('soma inbox não lida e enviados pendentes não vistos sem duplicar IDs', () => {
    expect(
      countUnreadNotifications(
        [inboxItem('inbox-unread', false), inboxItem('inbox-read', true)],
        [
          sentItem('sent-pending', false, 'PENDING'),
          sentItem('sent-read', true, 'PENDING'),
          sentItem('sent-self-only', false, 'PENDING', false),
          sentItem('inbox-unread', false, 'PENDING'),
          sentItem('sent-rejected', false, 'REJECTED'),
        ],
      ),
    ).toBe(2);
  });
});

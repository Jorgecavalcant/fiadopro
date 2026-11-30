import { AppView } from '../types';

/** Na home, as ações já ficam visíveis nos atalhos; o FAB aparece nas demais telas. */
export function showQuickFab(view: AppView): boolean {
  return view !== AppView.MENU && view !== AppView.DASHBOARD && view !== AppView.SUBSCRIPTIONS;
}

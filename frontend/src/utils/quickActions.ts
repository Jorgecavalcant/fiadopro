import { AppView } from '../types';

/** Telas em que o botão de ações fica disponível na navegação. */
export function showQuickActions(view: AppView): boolean {
  return view !== AppView.MENU && view !== AppView.SUBSCRIPTIONS;
}

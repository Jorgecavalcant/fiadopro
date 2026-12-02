import { Bell, Wallet } from 'lucide-react';
import type { Language } from '../types';

export function AppHeader({
  initial,
  language,
  notificationCount = 0,
  onAvatar,
  onLanguage,
  onNotifications,
}: {
  initial?: string;
  language: Language;
  notificationCount?: number;
  onAvatar?: () => void;
  onLanguage?: () => void;
  onNotifications?: () => void;
}) {
  const badge = notificationCount > 99 ? '99+' : notificationCount || null;
  return (
    <header className="fp-home-header">
      <div className="fp-home-brand">
        <span>
          <Wallet size={23} strokeWidth={1.5} aria-hidden="true" />
        </span>
        Fiado Pro
      </div>
      <div className="fp-hello-end">
        {onLanguage ? (
          <button type="button" className="fp-lang" onClick={onLanguage}>
            {language === 'pt-BR' ? 'PT' : 'EN'}
          </button>
        ) : null}
        <button
          type="button"
          className="fp-bell"
          onClick={onNotifications}
          aria-label={badge ? `Notificações, ${badge} pendentes` : 'Notificações'}
        >
          <Bell size={20} strokeWidth={1.5} />
          {badge && (
            <span className="fp-bell-badge" aria-hidden="true">
              {badge}
            </span>
          )}
        </button>
        <button type="button" className="fp-avatar" onClick={onAvatar} aria-label="Minha conta">
          {initial?.charAt(0).toUpperCase() || 'T'}
        </button>
      </div>
    </header>
  );
}

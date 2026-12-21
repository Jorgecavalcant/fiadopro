import { Fragment, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '../utils/usePrefersReducedMotion';
import {
  Home,
  Menu,
  Plus,
  ReceiptText,
  SquareSplitHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { AppView, Language, User } from '../types';
import { translations } from '../translations';
import { AppHeader } from './AppHeader';
import { getViewTitle } from '../utils/viewTitles';

interface LayoutProps {
  children: ReactNode;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  isPro: boolean;
  onUpgrade: () => void;
  user: User | null;
  onLogout: () => void;
  refundsCount?: number;
  ownerExpensesCount?: number;
  isAdmin?: boolean;
  onQuickAdd?: () => void;
  quickAddBlocked?: boolean;
  quickAddOpen?: boolean;
  notificationCount?: number;
}

type NavItem = {
  id: AppView;
  labelKey: 'dashboard' | 'customers' | 'splitBill' | 'statement' | 'menu';
  icon: LucideIcon;
};

export const SIDE_NAV: NavItem[] = [
  { id: AppView.DASHBOARD, labelKey: 'dashboard', icon: Home },
  { id: AppView.CUSTOMERS, labelKey: 'customers', icon: Users },
  { id: AppView.SPLIT_BILL, labelKey: 'splitBill', icon: SquareSplitHorizontal },
  { id: AppView.STATEMENT, labelKey: 'statement', icon: ReceiptText },
  { id: AppView.MENU, labelKey: 'menu', icon: Menu },
];

export const TAB_NAV: NavItem[] = SIDE_NAV.filter((item) => item.id !== AppView.SPLIT_BILL);
export const MOBILE_NAV: NavItem[] = [SIDE_NAV[0], SIDE_NAV[1], SIDE_NAV[3], SIDE_NAV[4]];

function activeNav(view: AppView): AppView {
  if (
    view === AppView.CUSTOMERS ||
    view === AppView.CUSTOMER_DETAIL ||
    view === AppView.TRANSACTION_DETAIL
  )
    return AppView.CUSTOMERS;
  if (view === AppView.STATEMENT) return AppView.STATEMENT;
  if (view === AppView.SPLIT_BILL) return AppView.SPLIT_BILL;
  if (
    view === AppView.DASHBOARD ||
    view === AppView.RECEIVABLES_LIST ||
    view === AppView.RECEIVED_LIST ||
    view === AppView.OVERDUE_LIST
  )
    return AppView.DASHBOARD;
  return AppView.MENU;
}

const Layout = ({
  children,
  activeView,
  setActiveView,
  language,
  setLanguage,
  user,
  onQuickAdd,
  quickAddBlocked,
  quickAddOpen,
  notificationCount,
}: LayoutProps) => {
  const t = translations[language];
  const reducedMotion = usePrefersReducedMotion();
  const scrollRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [activeView]);
  const openQuickAdd = (event: MouseEvent<HTMLButtonElement>) => {
    // Safari does not focus a button on pointer activation.
    event.currentTarget.focus({ preventScroll: true });
    onQuickAdd?.();
  };
  const isHome = activeView === AppView.DASHBOARD;
  const isRegistration = activeView === AppView.PROFILE;
  const quickAddLabel = language === 'pt-BR' ? 'Acesso rápido' : 'Quick actions';
  const current = activeNav(activeView);
  const item = SIDE_NAV.find((entry) => entry.id === current);
  const title = getViewTitle(activeView, language) ?? (item ? t[item.labelKey] : t.menu);
  const internal =
    activeView === AppView.CUSTOMER_DETAIL ||
    activeView === AppView.TRANSACTION_DETAIL ||
    activeView === AppView.EVENT_DETAIL;
  const hasHeading =
    activeView === AppView.DASHBOARD ||
    activeView === AppView.SUBSCRIPTIONS ||
    activeView === AppView.CUSTOMERS ||
    activeView === AppView.STATEMENT ||
    activeView === AppView.SPLIT_BILL ||
    activeView === AppView.MENU ||
    activeView === AppView.PROFILE ||
    activeView === AppView.NOTIFICATIONS ||
    activeView === AppView.INBOX ||
    activeView === AppView.RECEIVABLES_LIST ||
    activeView === AppView.RECEIVED_LIST ||
    activeView === AppView.OVERDUE_LIST ||
    activeView === AppView.TO_PAY ||
    activeView === AppView.MY_DEBTS ||
    activeView === AppView.MY_EXPENSES ||
    activeView === AppView.CUSTOMER_MANAGEMENT ||
    activeView === AppView.INSIGHTS ||
    activeView === AppView.HELP ||
    activeView === AppView.AUDIT_LOG ||
    activeView === AppView.CUSTOMER_DETAIL ||
    activeView === AppView.TRANSACTION_DETAIL ||
    activeView === AppView.EVENT_DETAIL;

  return (
    <div className={isHome ? 'fp-shell fp-shell--home' : isRegistration ? 'fp-shell fp-shell--registration' : 'fp-shell'}>
      <aside className="fp-side">
        <p className="fp-brand">Fiado Pro</p>
        {SIDE_NAV.map((entry) => {
          const Icon = entry.icon;
          const on = entry.id === current;
          return (
            <button
              key={entry.id}
              type="button"
              className={on ? 'on' : ''}
              onClick={() => setActiveView(entry.id)}
            >
              <Icon size={20} strokeWidth={1.5} />
              {t[entry.labelKey]}
            </button>
          );
        })}
        {onQuickAdd && (
          <button
            type="button"
            className="fp-side-add"
            aria-disabled={quickAddBlocked || undefined}
            onClick={quickAddBlocked ? undefined : openQuickAdd}
          >
            <Plus size={20} strokeWidth={1.5} />
            {quickAddLabel}
          </button>
        )}
      </aside>
      <div className="fp-main">
        {!internal && !isRegistration && (
          <div className="fp-top">
            <AppHeader
              initial={user?.name?.trim()}
              language={language}
              notificationCount={notificationCount}
              onLanguage={() => setLanguage(language === 'pt-BR' ? 'en' : 'pt-BR')}
              onAvatar={() => setActiveView(AppView.PROFILE)}
              onNotifications={() => setActiveView(AppView.NOTIFICATIONS)}
            />
          </div>
        )}
        <main className={isRegistration ? 'fp-registration-main' : 'fp-scroll'} ref={scrollRef} tabIndex={0}>
          <div className="fp-content">
            {!hasHeading && !isRegistration && <h1 className="fp-view-title">{title}</h1>}
            {children}
          </div>
        </main>
      </div>
      <nav
        hidden={isRegistration}
        className={onQuickAdd ? 'fp-tabbar fp-tabbar--with-add' : 'fp-tabbar'}
        aria-label={language === 'pt-BR' ? 'Navegação principal' : 'Main navigation'}
      >
        {MOBILE_NAV.map((entry) => {
          const Icon = entry.icon;
          const on = entry.id === (current === AppView.SPLIT_BILL ? AppView.MENU : current);
          return (
            <Fragment key={entry.id}>
              {entry.id === AppView.STATEMENT && onQuickAdd && (
                <motion.button
                  type="button"
                  className="fp-tabbar-add"
                  aria-label={quickAddLabel}
                  title={quickAddLabel}
                  aria-haspopup="dialog"
                  aria-expanded={Boolean(quickAddOpen)}
                  aria-disabled={quickAddBlocked || undefined}
                  onClick={quickAddBlocked ? undefined : openQuickAdd}
                  whileTap={reducedMotion || quickAddBlocked ? undefined : { scale: 0.96 }}
                  transition={{ duration: 0.11, ease: [0.22, 0.75, 0.23, 1] }}
                >
                  <Plus size={26} strokeWidth={1.5} />
                </motion.button>
              )}
              <button
                type="button"
                className={on ? 'on' : ''}
                aria-current={on ? 'page' : undefined}
                onClick={() => setActiveView(entry.id)}
              >
                <span aria-hidden="true">
                  <Icon size={21} strokeWidth={1.5} />
                </span>
                {entry.id === AppView.MENU && language === 'pt-BR' ? 'Mais' : t[entry.labelKey]}
              </button>
            </Fragment>
          );
        })}
      </nav>
    </div>
  );
};

export default Layout;

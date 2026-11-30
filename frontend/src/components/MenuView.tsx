import {
  Bell,
  HelpCircle,
  LayoutList,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
  ArrowDownLeft,
  Users,
} from 'lucide-react';
import { AppView } from '../types';
import { canShowCheckout } from '../utils/androidStore';
import { Button } from './ui/Button';
import { ListRow } from './ui/ListRow';

export function MenuView({
  isAdmin,
  isPro,
  onOpen,
  onLogout,
  onSubscriptions,
}: {
  isAdmin: boolean;
  isPro: boolean;
  onOpen: (view: AppView) => void;
  onLogout: () => void;
  onSubscriptions: () => void;
}) {
  const items: { view: AppView; title: string; subtitle: string; icon: typeof UserRound }[] = [
    {
      view: AppView.PROFILE,
      title: 'Minha conta',
      subtitle: 'Dados, Pix e preferências',
      icon: UserRound,
    },
    {
      view: AppView.SUBSCRIPTIONS,
      title: 'Assinaturas',
      subtitle: 'Plano e forma de pagamento',
      icon: ShieldCheck,
    },
    {
      view: AppView.MY_DEBTS,
      title: 'Minhas dívidas',
      subtitle: 'O que você deve',
      icon: ArrowDownLeft,
    },
    {
      view: AppView.NOTIFICATIONS,
      title: 'Lembretes',
      subtitle: 'O que precisa de decisão',
      icon: Bell,
    },
    {
      view: AppView.TO_PAY,
      title: 'Dinheiro a devolver',
      subtitle: 'Valores que você precisa devolver',
      icon: ArrowDownLeft,
    },
    {
      view: AppView.MY_EXPENSES,
      title: 'Minhas despesas',
      subtitle: 'O que você gastou',
      icon: Wallet,
    },
    { view: AppView.CUSTOMER_MANAGEMENT, title: 'Gestão', subtitle: 'Rankings', icon: LayoutList },
    { view: AppView.INSIGHTS, title: 'Insights', subtitle: 'Leitura dos números', icon: Sparkles },
    { view: AppView.SPLIT_BILL, title: 'Dividir conta', subtitle: 'Ratear um valor', icon: Users },
    { view: AppView.HELP, title: 'Ajuda', subtitle: 'Como usar o Fiado Pro', icon: HelpCircle },
  ];
  if (isAdmin) {
    items.push({ view: AppView.ADMIN, title: 'Admin', subtitle: 'Contas', icon: ShieldCheck });
  }

  return (
    <div>
      {(
        [
          ['Conta', [AppView.PROFILE, AppView.NOTIFICATIONS, AppView.MY_DEBTS]],
          ['Plano', [AppView.SUBSCRIPTIONS]],
          ['Movimento', [AppView.TO_PAY, AppView.MY_EXPENSES, AppView.SPLIT_BILL]],
          ['Análises', [AppView.CUSTOMER_MANAGEMENT, AppView.INSIGHTS]],
          ['Ajuda', [AppView.HELP, ...(isAdmin ? [AppView.ADMIN] : [])]],
        ] as [string, AppView[]][]
      ).map(([group, views]) => (
        <section key={group} aria-label={group} style={{ marginBottom: 16 }}>
          <h2
            style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: 'var(--fp-muted)' }}
          >
            {group}
          </h2>
          <div className="fp-list fp-menu">
            {items
              .filter((item) => views.includes(item.view))
              .map((item) => (
                <ListRow
                  key={item.view}
                  icon={item.icon}
                  title={item.title}
                  subtitle={item.subtitle}
                  onClick={() => onOpen(item.view)}
                />
              ))}
          </div>
        </section>
      ))}
      {!isPro && canShowCheckout() ? (
        <div style={{ marginTop: 12 }}>
          <Button variant="primary" block onClick={onSubscriptions}>
            Conhecer o PRO
          </Button>
        </div>
      ) : null}
      <div style={{ marginTop: 12 }}>
        <Button variant="danger" block onClick={onLogout}>
          Sair
        </Button>
      </div>
    </div>
  );
}

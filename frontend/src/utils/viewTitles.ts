import { AppView, type Language } from '../types';

const VIEW_TITLES: Partial<Record<AppView, string>> = {
  [AppView.PROFILE]: 'Minha conta',
  [AppView.NOTIFICATIONS]: 'Lembretes',
  [AppView.MY_DEBTS]: 'Minhas dívidas',
  [AppView.TO_PAY]: 'Dinheiro a devolver',
  [AppView.MY_EXPENSES]: 'Minhas despesas',
  [AppView.CUSTOMER_MANAGEMENT]: 'Gestão',
  [AppView.INSIGHTS]: 'Insights',
  [AppView.HELP]: 'Ajuda',
  [AppView.ADMIN]: 'Admin',
  [AppView.RECEIVABLES_LIST]: 'Me devem',
  [AppView.RECEIVED_LIST]: 'Recebi',
  [AppView.TRANSACTION_DETAIL]: 'Detalhe do lançamento',
  [AppView.OVERDUE_LIST]: 'Em atraso',
  [AppView.DEBTORS_LIST]: 'Clientes devedores',
};
const VIEW_TITLES_EN: Partial<Record<AppView, string>> = {
  [AppView.PROFILE]: 'My account',
  [AppView.NOTIFICATIONS]: 'Reminders',
  [AppView.MY_DEBTS]: 'My debts',
  [AppView.TO_PAY]: 'Money to return',
  [AppView.MY_EXPENSES]: 'My expenses',
  [AppView.CUSTOMER_MANAGEMENT]: 'Management',
  [AppView.INSIGHTS]: 'Insights',
  [AppView.HELP]: 'Help',
  [AppView.ADMIN]: 'Admin',
  [AppView.RECEIVABLES_LIST]: 'They owe me',
  [AppView.RECEIVED_LIST]: 'Received',
  [AppView.TRANSACTION_DETAIL]: 'Transaction details',
  [AppView.OVERDUE_LIST]: 'Overdue',
  [AppView.DEBTORS_LIST]: 'Customers who owe me',
};

export function getViewTitle(view: AppView, language: Language): string | undefined {
  return (language === 'en' ? VIEW_TITLES_EN : VIEW_TITLES)[view];
}

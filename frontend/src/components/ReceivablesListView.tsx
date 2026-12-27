import type { CustomerWithBalance } from '../types';
import type { Translation } from '../translations';
import { formatPhoneDisplay } from '../utils/formatPhoneDisplay';
import { BalanceListView } from './BalanceListView';

export default function ReceivablesListView({
  receivables,
  formatCurrency,
  navigateToCustomer,
  t,
}: {
  receivables: CustomerWithBalance[];
  formatCurrency: (value: number) => string;
  navigateToCustomer: (id: string) => void;
  t: Translation;
}) {
  return (
    <BalanceListView
      title={t.receivablesList}
      description="Veja o que ainda está em aberto por cliente."
      summaryLabel="Total a receber"
      total={receivables.reduce((sum, customer) => sum + customer.balance, 0)}
      rows={receivables.map((customer) => ({
        ...customer,
        amount: customer.balance,
        subtitle: customer.phone ? formatPhoneDisplay(customer.phone) : 'Telefone pendente',
      }))}
      emptyText="Ninguém Me deve no momento"
      formatCurrency={formatCurrency}
      onOpen={navigateToCustomer}
    />
  );
}

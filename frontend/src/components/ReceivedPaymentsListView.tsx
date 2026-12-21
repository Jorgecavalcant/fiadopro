import { ArrowDownLeft } from 'lucide-react';
import { formatPhoneDisplay } from '../utils/formatPhoneDisplay';
import { BalanceListView } from './BalanceListView';

export type ReceivedPaymentRow = {
  id: string;
  name: string;
  phone?: string;
  totalReceived: number;
};

export function ReceivedPaymentsListView({
  rows,
  formatCurrency,
  navigateToCustomer,
}: {
  rows: ReceivedPaymentRow[];
  formatCurrency: (value: number) => string;
  navigateToCustomer: (id: string) => void;
}) {
  return (
    <BalanceListView
      title="Recebi"
      description="Total dos pagamentos registrados por cliente."
      summaryLabel="Total recebido"
      total={rows.reduce((sum, row) => sum + row.totalReceived, 0)}
      tone="paid"
      icon={ArrowDownLeft}
      rows={rows.map((row) => ({
        ...row,
        amount: row.totalReceived,
        subtitle: row.phone ? formatPhoneDisplay(row.phone) : 'Telefone pendente',
      }))}
      emptyText="Nenhum pagamento recebido ainda"
      formatCurrency={formatCurrency}
      onOpen={navigateToCustomer}
    />
  );
}

export default ReceivedPaymentsListView;

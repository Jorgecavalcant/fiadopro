import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { CustomerWithBalance } from '../types';
import { BottomSheet } from './ui/BottomSheet';
import { Initials } from './ui/Initials';
import { ListRow } from './ui/ListRow';
import { SearchField } from './ui/SearchField';

export type QuickEntryType = 'DEBT' | 'PAYMENT';

export function QuickEntrySheet({
  step,
  type,
  search,
  customers,
  formatCurrency,
  onType,
  onBack,
  onSearch,
  onCustomer,
  onNew,
  onClose,
}: {
  step: 1 | 2;
  type: QuickEntryType;
  search: string;
  customers: CustomerWithBalance[];
  formatCurrency: (amount: number) => string;
  onType: (type: QuickEntryType) => void;
  onBack: () => void;
  onSearch: (value: string) => void;
  onCustomer: (customer: CustomerWithBalance) => void;
  onNew: (name: string) => void;
  onClose: () => void;
}) {
  const choosingType = step === 1;
  const title = choosingType ? 'Acesso rápido' : type === 'DEBT' ? 'Me devem' : 'Recebi';
  const availableCustomers = customers
    .filter((customer) => customer.isActive !== false)
    .slice(0, 12);

  return (
    <BottomSheet
      title={title}
      subtitle={choosingType ? 'O que você quer registrar?' : 'Escolha o cliente.'}
      onBack={choosingType ? undefined : onBack}
      onClose={onClose}
    >
      {choosingType ? (
        <div className="fp-list">
          <ListRow
            icon={ArrowUpRight}
            iconTone="debt"
            title="Me devem"
            subtitle="Registrar fiado"
            onClick={() => onType('DEBT')}
          />
          <ListRow
            icon={ArrowDownLeft}
            iconTone="paid"
            title="Recebi"
            subtitle="Registrar recebimento"
            onClick={() => onType('PAYMENT')}
          />
        </div>
      ) : (
        <>
          <SearchField label="Buscar cliente" value={search} onChange={onSearch} />
          <div className="fp-list fp-entry-candidates">
            {availableCustomers.map((customer) => {
              const tone =
                customer.rawBalance > 0
                  ? 'receivable'
                  : customer.rawBalance < 0
                    ? 'payable'
                    : 'settled';
              return (
                <button
                  type="button"
                  className="fp-list-row"
                  key={customer.id}
                  onClick={() => onCustomer(customer)}
                >
                  <Initials name={customer.name} />
                  <span className="fp-list-grow">
                    <strong>{customer.name}</strong>
                    {customer.counterpartClosed && <span>Conta encerrada</span>}
                    {customer.isActive === false && <span>Inativo</span>}
                  </span>
                  <span className={`fp-customer-row-balance ${tone}`}>
                    {customer.rawBalance === 0 ? (
                      'Em dia'
                    ) : (
                      <strong>{formatCurrency(Math.abs(customer.rawBalance))}</strong>
                    )}
                    {customer.rawBalance !== 0 && (
                      <small>{customer.rawBalance > 0 ? 'Te deve' : 'A devolver'}</small>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          {availableCustomers.length === 0 && (
            <p role="status">
              {search.trim()
                ? 'Nenhum cliente encontrado'
                : customers.length
                  ? 'Nenhum cliente ativo. Reative alguém em Clientes para registrar.'
                  : 'Nenhum cliente cadastrado ainda'}
            </p>
          )}
          <button
            type="button"
            className="fp-text-link fp-sheet-add"
            onClick={() => onNew(customers.length === 0 ? search : '')}
          >
            {search.trim() && customers.length === 0 ? `Cadastrar “${search}”` : 'Novo cliente'}
          </button>
        </>
      )}
    </BottomSheet>
  );
}

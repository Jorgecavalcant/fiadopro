import { Search, UserMinus, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CustomerWithBalance } from '../types';
import { getVisibleCustomers } from '../utils/customerList';
import { EmptyState } from './ui/EmptyState';
import { Initials } from './ui/Initials';
import { SearchField } from './ui/SearchField';

type Filter = 'all' | 'receivable' | 'payable';

interface CustomersListViewProps {
  title?: string;
  customers: CustomerWithBalance[];
  search: string;
  onSearch: (value: string) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  formatCurrency: (value: number) => string;
  planLimit: number;
  onToggleActive: (customer: CustomerWithBalance) => void;
}

export default function CustomersListView({
  title = 'Clientes',
  customers,
  search,
  onSearch,
  onOpen,
  onNew,
  formatCurrency,
  planLimit,
  onToggleActive,
}: CustomersListViewProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const receivable = customers.reduce((sum, customer) => sum + Math.max(0, customer.rawBalance), 0);
  const payable = customers.reduce((sum, customer) => sum + Math.max(0, -customer.rawBalance), 0);
  const visible = useMemo(
    () => getVisibleCustomers(customers, search, filter),
    [customers, filter, search],
  );
  const tabs: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'receivable', label: 'Me devem' },
    { id: 'payable', label: 'Eu devo' },
  ];

  return (
    <section className="fp-customers-list" aria-label={title}>
      <div className="fp-customers-top">
        <h1 className="fp-view-title">{title}</h1>
        <p className="fp-view-lead">
          {
            customers.filter((customer) => !customer.isCounterpart && customer.isActive !== false)
              .length
          }{' '}
          ativos de {Number.isFinite(planLimit) ? planLimit : 'ilimitado'} vagas
        </p>
        <button type="button" onClick={onNew} className="fp-btn fp-btn-primary fp-btn-block">
          <UserPlus size={18} strokeWidth={1.5} aria-hidden="true" /> Novo cliente
        </button>
        <SearchField value={search} onChange={onSearch} label="Buscar nome, telefone ou e-mail" />
        <div className="fp-customers-summary" aria-label="Resumo dos saldos">
          <div>
            <span>A receber</span>
            <strong>{formatCurrency(receivable)}</strong>
          </div>
          <div>
            <span>A devolver</span>
            <strong>{formatCurrency(payable)}</strong>
          </div>
        </div>
        <div
          className="fp-filter-tabs fp-filter-tabs--customers"
          role="group"
          aria-label="Filtrar clientes"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      {visible.length ? (
        <div className="fp-list fp-customers-rows">
          {visible.map((customer) => {
            const tone =
              customer.rawBalance > 0
                ? 'receivable'
                : customer.rawBalance < 0
                  ? 'payable'
                  : 'settled';
            const balanceLabel =
              customer.rawBalance > 0
                ? customer.isCounterpart
                  ? 'Você tem crédito'
                  : 'Te deve'
                : customer.isCounterpart
                  ? 'Você deve'
                  : 'A devolver';
            const statusLabel = customer.isActive === false ? 'Reativar' : 'Inativar';
            const StatusIcon = customer.isActive === false ? UserPlus : UserMinus;
            return (
              <div key={customer.id} className="fp-customer-row-wrap">
                <button type="button" className="fp-list-row" onClick={() => onOpen(customer.id)}>
                  <Initials name={customer.name} />
                  <span className="fp-list-grow">
                    <strong>{customer.name}</strong>
                    {customer.isActive === false && <span>Inativo</span>}
                    {customer.counterpartClosed && <span>Conta encerrada</span>}
                    {customer.isOverdue && <span>Em atraso</span>}
                  </span>
                  <span className={`fp-customer-row-balance ${tone}`}>
                    {customer.rawBalance === 0 ? (
                      'Em dia'
                    ) : (
                      <>
                        <strong>{formatCurrency(Math.abs(customer.rawBalance))}</strong>
                        <small>{balanceLabel}</small>
                      </>
                    )}
                  </span>
                </button>
                {!customer.isCounterpart && (
                  <button
                    type="button"
                    className="fp-customer-status-button"
                    title={statusLabel}
                    onClick={() => onToggleActive(customer)}
                  >
                    <StatusIcon size={17} strokeWidth={1.5} aria-hidden="true" />
                    <span className="sr-only">{statusLabel}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : search ? (
        <EmptyState
          text="Ninguém encontrado"
          description="Tente outro nome, telefone ou e-mail."
          icon={Search}
        >
          <button type="button" className="fp-text-link" onClick={() => onSearch('')}>
            Limpar busca
          </button>
        </EmptyState>
      ) : filter !== 'all' && customers.length > 0 ? (
        <EmptyState
          text="Ninguém neste filtro"
          description="Consulte a lista de todos os clientes."
          icon={Users}
        >
          <button type="button" className="fp-text-link" onClick={() => setFilter('all')}>
            Ver todos
          </button>
        </EmptyState>
      ) : (
        <EmptyState
          text="Nenhum cliente por aqui"
          description="Cadastre um cliente para começar."
          icon={Users}
        >
          <button type="button" className="fp-text-link" onClick={onNew}>
            Novo cliente
          </button>
        </EmptyState>
      )}
    </section>
  );
}

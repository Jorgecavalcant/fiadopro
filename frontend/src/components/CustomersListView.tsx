import { ChevronRight, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CustomerWithBalance } from '../types';
import { getVisibleCustomers } from '../utils/customerList';

type Filter = 'all' | 'receivable' | 'payable';

interface CustomersListViewProps {
  customers: CustomerWithBalance[];
  search: string;
  onSearch: (value: string) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  formatCurrency: (value: number) => string;
  planLimit: number;
  onToggleActive: (customer: CustomerWithBalance) => void;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] || '').join('').toLocaleUpperCase('pt-BR');
}

export default function CustomersListView({ customers, search, onSearch, onOpen, onNew, formatCurrency, planLimit, onToggleActive }: CustomersListViewProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const receivable = customers.reduce((sum, customer) => sum + Math.max(0, customer.rawBalance), 0);
  const payable = customers.reduce((sum, customer) => sum + Math.max(0, -customer.rawBalance), 0);
  const counts = {
    all: customers.length,
    receivable: customers.filter((customer) => customer.rawBalance > 0).length,
    payable: customers.filter((customer) => customer.rawBalance < 0).length,
  };
  const visible = useMemo(() => getVisibleCustomers(customers, search, filter), [customers, filter, search]);
  const tabs: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'receivable', label: 'Me devem' },
    { id: 'payable', label: 'Eu devo' },
  ];

  return (
    <section className="fp-customers-list" aria-label="Clientes">
      <div className="fp-customers-top">
        <div className="fp-customers-heading">
          <p className="fp-customers-meta">{customers.filter((customer) => !customer.isCounterpart && customer.isActive !== false).length} ativos de {Number.isFinite(planLimit) ? planLimit : 'ilimitado'} vagas</p>
          <button type="button" onClick={onNew} className="fp-btn fp-btn-primary fp-customers-add"><UserPlus size={20} aria-hidden="true"/><span>Novo cliente</span></button>
        </div>
        <label className="fp-customers-search">
          <span className="sr-only">Buscar por nome, telefone ou e-mail</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>
          <input type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Buscar por nome, telefone ou e-mail" />
        </label>
        <div className="fp-customers-summary" aria-label="Resumo dos saldos">
          <div><span>A receber</span><strong>{formatCurrency(receivable)}</strong></div>
          <div><span>A devolver</span><strong>{formatCurrency(payable)}</strong></div>
        </div>
        <div className="fp-customers-filters" role="group" aria-label="Filtrar clientes">
          {tabs.map((tab) => <button key={tab.id} type="button" aria-pressed={filter === tab.id} onClick={() => setFilter(tab.id)}>{tab.label}<span>{counts[tab.id]}</span></button>)}
        </div>
      </div>
      {visible.length ? <div className="fp-customers-scroll"><div className="fp-customers-rows">
        {visible.map((customer) => {
          const tone = customer.rawBalance > 0 ? 'receivable' : customer.rawBalance < 0 ? 'payable' : 'settled';
          const amount = customer.isCounterpart
            ? customer.rawBalance > 0
              ? `você tem crédito ${formatCurrency(customer.rawBalance)}`
              : customer.rawBalance < 0
                ? `você deve ${formatCurrency(Math.abs(customer.rawBalance))}`
                : 'em dia'
            : customer.rawBalance > 0
              ? `te deve ${formatCurrency(customer.rawBalance)}`
              : customer.rawBalance < 0
                ? `você deve ${formatCurrency(Math.abs(customer.rawBalance))}`
                : 'em dia';
          return <div key={customer.id} className={`fp-customer-row-wrap${customer.isActive === false ? ' is-inactive' : ''}`}>
            <button type="button" className="fp-customer-row" onClick={() => onOpen(customer.id)}>
            <span className="fp-customer-row-avatar" aria-hidden="true">{initials(customer.name)}</span>
            <span className="fp-customer-row-name">{customer.name}{customer.isActive === false && <small className="fp-customer-inactive-label">Inativo</small>}{customer.counterpartClosed && <small>conta encerrada</small>}</span>
            <span className={`fp-customer-row-balance ${tone}`}>{amount}</span>
            <ChevronRight className="fp-customer-row-chevron" size={19} aria-hidden="true"/>
            </button>
            {!customer.isCounterpart && <button type="button" className="fp-customer-status-button" onClick={() => onToggleActive(customer)}>{customer.isActive === false ? 'Reativar' : 'Inativar'}</button>}
          </div>;
        })}
      </div></div> : <div className="fp-customers-empty" role="status">{search ? <><strong>Ninguém encontrado</strong><span>Tente outro nome, telefone ou e-mail.</span></> : filter !== 'all' && customers.length > 0 ? <><strong>Ninguém neste filtro</strong><span>Veja em Todos ou cadastre mais clientes.</span></> : <><strong>Nenhum cliente por aqui</strong><span>Cadastre um cliente para começar.</span><button type="button" onClick={onNew}>Novo cliente</button></>}</div>}
    </section>
  );
}

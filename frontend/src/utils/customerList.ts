import type { CustomerWithBalance } from '../types';
import { matchesCustomerSearch } from './customerSearch';

export type CustomerListFilter = 'all' | 'receivable' | 'payable';

export function getVisibleCustomers(customers: CustomerWithBalance[], search: string, filter: CustomerListFilter) {
  const group = (value: number) => value > 0 ? 0 : value < 0 ? 1 : 2;
  return customers
    .filter((customer) => matchesCustomerSearch(customer, search))
    .filter((customer) => filter === 'all' || (filter === 'receivable' ? customer.rawBalance > 0 : customer.rawBalance < 0))
    .sort((a, b) => {
      const groupDifference = group(a.rawBalance) - group(b.rawBalance);
      return groupDifference || (group(a.rawBalance) === 0 ? b.rawBalance - a.rawBalance : Math.abs(b.rawBalance) - Math.abs(a.rawBalance)) || a.name.localeCompare(b.name, 'pt-BR');
    });
}

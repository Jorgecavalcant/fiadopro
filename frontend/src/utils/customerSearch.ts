export function normalizeCustomerSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
}

export function matchesCustomerSearch(
  customer: { name?: string | null; phone?: string | null; email?: string | null },
  search: string,
): boolean {
  const query = normalizeCustomerSearch(search);
  if (!query) return true;

  const digits = search.replace(/\D/g, '');
  return normalizeCustomerSearch(customer.name || '').includes(query) ||
    normalizeCustomerSearch(customer.email || '').includes(query) ||
    (!!digits && (customer.phone || '').replace(/\D/g, '').includes(digits));
}

export function customerNameError(name: string): string | null {
  return name.trim() ? null : 'Informe o nome';
}

export function customerPhoneError(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  return digits && digits.length !== 10 && digits.length !== 11
    ? 'Informe um telefone brasileiro válido com DDD'
    : null;
}

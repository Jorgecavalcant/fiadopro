export const BLOCK_REASON_LABEL: Record<string, string> = {
  judicial: 'Judicial',
  fraude: 'Fraude',
  pedido_do_usuario: 'Pedido do usuário',
  outro: 'Outro',
};

const TYPE_LABELS: Record<string, string> = {
  DEBT: 'Fiado',
  PAYMENT: 'Pagamento',
  ABATIMENTO: 'Abatimento',
  SETTLEMENT: 'Abatimento',
  REFUND: 'Devolução',
  RETURN: 'Devolução',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  REJECTED: 'Recusado',
};

export function adminTypeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return TYPE_LABELS[value.toUpperCase()] ?? value;
}

export function adminStatusLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return STATUS_LABELS[value.toUpperCase()] ?? value;
}

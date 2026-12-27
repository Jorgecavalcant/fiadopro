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
  REFUND_PAYMENT: 'Devolução',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  REJECTED: 'Recusado',
  REFUNDED: 'Devolvido',
  CANCELLED: 'Cancelado',
  CANCELED: 'Cancelado',
  EXPIRED: 'Expirado',
  PROCESSING: 'Em processamento',
  SETTLED: 'Concluído',
};

const FORMAT_LABELS: Record<string, string> = {
  pdf: 'PDF',
  xlsx: 'planilha',
  csv: 'CSV',
};

function humanizeAdminCode(value: string): string {
  return value
    .toLocaleLowerCase('pt-BR')
    .replace(/[_-]+/g, ' ')
    .replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

export function adminTypeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return TYPE_LABELS[value.toUpperCase()] ?? humanizeAdminCode(value);
}

export function adminStatusLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return STATUS_LABELS[value.toUpperCase()] ?? humanizeAdminCode(value);
}

export function adminFormatLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return FORMAT_LABELS[value.toLowerCase()] ?? value;
}

import { Notice } from './ui/Notice';
import type { TransactionType } from '../types';
import { wholeAmount } from '../utils/launchBalance';

export function balanceDirection(
  rawBalance: number,
  formatCurrency: (value: number) => string,
): { text: string; color: string } {
  if (rawBalance > 0) {
    return { text: `Me devem ${formatCurrency(rawBalance)}`, color: 'var(--fp-debt)' };
  }
  if (rawBalance < 0) {
    return {
      text: `Você deve ${formatCurrency(Math.abs(rawBalance))}`,
      color: 'var(--fp-received)',
    };
  }
  return { text: 'Em dia', color: '#3A4250' };
}

export function counterpartBalanceDirection(
  rawBalance: number,
  formatCurrency: (value: number) => string,
): { text: string; color: string } {
  if (rawBalance > 0) {
    return { text: `Você deve ${formatCurrency(rawBalance)}`, color: 'var(--fp-debt)' };
  }
  if (rawBalance < 0) {
    return {
      text: `Você tem crédito ${formatCurrency(Math.abs(rawBalance))}`,
      color: 'var(--fp-received)',
    };
  }
  return { text: 'Em dia', color: '#3A4250' };
}

/** O mesmo cartão das quatro abas de lançamento. */
export function CurrentBalanceBanner({
  customerName,
  rawBalance,
  formatCurrency,
}: {
  customerName?: string;
  rawBalance: number;
  formatCurrency: (value: number) => string;
}) {
  const sense = balanceDirection(rawBalance, formatCurrency);
  return (
    <div className="fp-card fp-balance-now" role="status" aria-label="Saldo atual">
      {customerName ? (
        <>
          <div className="fp-entry-customer">
            <strong>{customerName}</strong>
            <span>Saldo atual</span>
          </div>
          <div className="fp-entry-customer">
            <p>
              {rawBalance > 0
                ? 'A receber deste cliente'
                : rawBalance < 0
                  ? 'A devolver a este cliente'
                  : 'Em dia'}
            </p>
            <strong>{formatCurrency(Math.abs(rawBalance))}</strong>
          </div>
        </>
      ) : (
        <div>
          <p>Saldo atual</p>
          <strong style={{ color: sense.color }}>{sense.text}</strong>
        </div>
      )}
    </div>
  );
}

/** Aviso de saldo credor. Sem botão. Só quando o lojista deve ao cliente. */
export function CreditBalanceNotice({
  rawBalance,
  formatCurrency,
}: {
  rawBalance: number;
  formatCurrency: (value: number) => string;
}) {
  if (rawBalance >= 0) return null;
  const money = formatCurrency(Math.abs(rawBalance));
  return (
    <Notice data-credit-notice="" role="status" title={`Você deve ${money} a este cliente`}>
      Use Devolução para devolver o dinheiro ou Abatimento para descontar em compras futuras.
    </Notice>
  );
}

export function WholeBalanceButton({
  type,
  rawBalance,
  onFill,
}: {
  type: TransactionType;
  rawBalance: number;
  onFill: (amount: number) => void;
}) {
  if (type !== 'REFUND' && type !== 'ABATIMENTO') return null;
  const amount = wholeAmount(rawBalance, type);
  if (amount == null) return null;
  const label = type === 'REFUND' ? 'Devolver tudo' : 'Abater tudo';
  return (
    <button
      type="button"
      onClick={() => onFill(amount)}
      className="fp-btn fp-btn-secondary fp-btn-block"
    >
      {label}
    </button>
  );
}

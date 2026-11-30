import type { ReactNode } from 'react';
import { formatPhoneDisplay } from '../utils/formatPhoneDisplay';

/** Cartão do cliente sem repetir o nome, que fica só no cabeçalho. */
export function CustomerIdentity({
  name,
  phone,
  balanceText,
  balanceColor,
  score,
  scoreLabel,
  trusted,
  onToggleTrusted,
  balanceLabel = 'Dívida atual',
  showScore = true,
  children,
}: {
  name: string;
  phone?: string;
  balanceText: string;
  balanceColor: string;
  score: number;
  scoreLabel: string;
  trusted?: boolean;
  onToggleTrusted?: () => void;
  balanceLabel?: string;
  showScore?: boolean;
  children?: ReactNode;
}) {
  return (
    <article className="fp-card fp-identity">
      <div className="fp-identity-top">
        <span className="fp-avatar" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <div>
          {phone ? (
            <p>{formatPhoneDisplay(phone)}</p>
          ) : (
            <p>Telefone pendente — adicione para não perder este cadastro</p>
          )}
        </div>
      </div>
      <p className="fp-kicker">{balanceLabel}</p>
      <p className="fp-identity-balance" style={{ color: balanceColor }}>
        {balanceText}
      </p>
      {showScore && <div className="fp-score">
        <span className="fp-score-title">Pontualidade</span>
        <div className="fp-score-track" aria-hidden="true">
          <span style={{ width: `${Math.min(100, score / 10)}%` }} />
        </div>
        <strong aria-label={`${score} ${scoreLabel}`}>{score}</strong>
        <span className="fp-score-label">{scoreLabel}</span>
        {onToggleTrusted ? (
          <button type="button" className="fp-text-link min-h-11 px-2" onClick={onToggleTrusted} title="Marcar cliente como confiável">
            {trusted ? 'Confiável' : 'Marcar confiável'}
          </button>
        ) : null}
      </div>}
      {showScore && <p className="fp-score-help">A marcação é manual e não altera a pontuação.</p>}
      {children}
    </article>
  );
}

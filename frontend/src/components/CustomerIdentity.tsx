import type { ReactNode } from 'react';
import { Initials } from './ui/Initials';
import { formatPhoneDisplay } from '../utils/formatPhoneDisplay';

/** Cartão do cliente sem repetir o nome, que fica só no cabeçalho. */
export function CustomerIdentity({
  name,
  phone,
  email,
  balanceText,
  balanceColor = 'var(--fp-ink)',
  balanceAmount,
  overdue,
  score,
  scoreLabel,
  trusted,
  onToggleTrusted,
  onOpenSettings,
  balanceLabel = 'Dívida atual',
  showScore = true,
  children,
}: {
  name: string;
  phone?: string;
  email?: string;
  balanceText: string;
  balanceColor?: string;
  balanceAmount?: string;
  overdue?: boolean;
  score: number;
  scoreLabel: string;
  trusted?: boolean;
  onToggleTrusted?: () => void;
  onOpenSettings?: () => void;
  balanceLabel?: string;
  showScore?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="fp-identity-top">
        <Initials name={name} />
        <div>
          {balanceAmount !== undefined && <h1 className="fp-view-title">{onOpenSettings ? <button type="button" className="fp-text-link" onClick={onOpenSettings} aria-label={`Dados e configurações de ${name}`}>{name}</button> : name}</h1>}
          {phone ? (
            <p>{formatPhoneDisplay(phone)}</p>
          ) : (
            <p>Telefone pendente — adicione para não perder este cadastro</p>
          )}
          {email && <p>{email}</p>}
        </div>
      </div>
      <article className="fp-card fp-identity">
        <div className="fp-identity-label">
          <span>{balanceLabel}</span>
          {overdue && <span className="fp-status-pill danger">Em atraso</span>}
        </div>
        {balanceAmount === undefined ? (
          <p className="fp-identity-balance" style={{ color: balanceColor }}>
            {balanceText}
          </p>
        ) : (
          <>
            <strong className="fp-identity-balance">{balanceAmount}</strong>
            <p className="fp-identity-direction">{balanceText}</p>
          </>
        )}
        {showScore && (
          <div className="fp-score">
            <span className="fp-score-title">Pontualidade</span>
            <strong aria-label={`${score} de 1000, ${scoreLabel}`}>{score} / 1.000</strong>
            <div className="fp-score-track" aria-hidden="true">
              <span style={{ width: `${Math.min(100, score / 10)}%` }} />
            </div>
            <span className="fp-score-label">{scoreLabel}</span>
            <details>
              <summary>Como é calculada?</summary>
              <p>Sem histórico confirmado, começa em 500. Com histórico, parte de 700 e considera pagamentos e abatimentos, vencimentos, saldo em aberto e proporção paga. A nota vai de 0 a 1.000.</p>
            </details>
            {onToggleTrusted ? (
              <button
                type="button"
                className="fp-text-link min-h-[44px] min-w-[44px] px-2"
                onClick={onToggleTrusted}
                title="A marcação é manual e não altera a pontuação."
              >
                {trusted ? 'Confiável' : 'Marcar como confiável'}
              </button>
            ) : null}
          </div>
        )}
        {children}
      </article>
    </>
  );
}

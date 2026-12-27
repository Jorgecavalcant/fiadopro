import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  onBack,
  actions,
  badge,
  backLabel,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  actions?: ReactNode;
  badge?: ReactNode;
  backLabel?: string;
}) {
  return (
    <header className="fp-page-head">
      <button
        type="button"
        className={backLabel ? 'fp-page-back-label' : undefined}
        onClick={onBack}
        aria-label={backLabel ?? 'Voltar'}
      >
        <ChevronLeft size={22} strokeWidth={1.5} aria-hidden="true" />
        {backLabel}
      </button>
      <div className="fp-page-titles">
        <div className="fp-page-title-line">
          {title && <h1>{title}</h1>}
          {badge}
        </div>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="fp-page-actions">{actions}</div> : null}
    </header>
  );
}

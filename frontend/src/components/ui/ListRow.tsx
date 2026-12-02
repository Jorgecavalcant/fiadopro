import { ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Initials } from './Initials';
import { IconCircle } from './IconCircle';

export function ListRow({
  icon,
  initials,
  title,
  subtitle,
  amount,
  amountTone,
  iconTone,
  onClick,
}: {
  icon?: LucideIcon;
  initials?: boolean;
  title: string;
  subtitle?: string;
  amount?: string;
  amountTone?: 'in' | 'plain' | 'debt';
  iconTone?: 'debt' | 'paid';
  onClick?: () => void;
}) {
  return (
    <button type="button" className="fp-list-row" onClick={onClick}>
      {icon ? (
        <IconCircle icon={icon} tone={iconTone} />
      ) : initials ? (
        <Initials name={title} />
      ) : null}
      <span className="fp-list-grow">
        <strong>{title}</strong>
        {subtitle ? <span>{subtitle}</span> : null}
      </span>
      {amount ? (
        <span className={`fp-list-amt${amountTone ? ` ${amountTone}` : ''}`}>{amount}</span>
      ) : null}
      <ChevronRight className="fp-chev" size={18} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}

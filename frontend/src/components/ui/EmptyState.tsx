import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconCircle } from './IconCircle';

export function EmptyState({
  text,
  icon,
  description,
  children,
}: {
  text: string;
  icon?: LucideIcon;
  description?: string;
  children?: ReactNode;
}) {
  if (!icon && !description && !children) return <p className="fp-empty">{text}</p>;
  return (
    <div className="fp-empty-panel" role="status">
      {icon && <IconCircle icon={icon} />}
      <strong>{text}</strong>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}

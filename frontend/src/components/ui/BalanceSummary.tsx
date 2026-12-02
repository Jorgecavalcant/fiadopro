import type { ReactNode } from 'react';

export function BalanceSummary({
  label,
  amount,
  tone,
  children,
}: {
  label: string;
  amount: string;
  tone?: 'debt' | 'paid';
  children?: ReactNode;
}) {
  return (
    <section className="fp-balance-summary" data-tone={tone} aria-label={label}>
      <p>{label}</p>
      <strong>{amount}</strong>
      {children && <small>{children}</small>}
    </section>
  );
}

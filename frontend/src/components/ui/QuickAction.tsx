import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '../../utils/usePrefersReducedMotion';

export function QuickAction({
  icon: Icon,
  label,
  onClick,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  tone?: 'debt' | 'paid';
}) {
  const reducedMotion = usePrefersReducedMotion();
  const pillClass =
    tone === 'debt'
      ? 'fp-quick-pill fp-quick-pill--debt'
      : tone === 'paid'
        ? 'fp-quick-pill fp-quick-pill--paid'
        : 'fp-quick-pill';

  return (
    <motion.button
      type="button"
      className="fp-quick"
      onClick={
        onClick &&
        ((event) => {
          event.currentTarget.focus({ preventScroll: true });
          onClick();
        })
      }
      aria-label={label}
      title={label}
      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
      transition={{ duration: 0.11, ease: [0.22, 0.75, 0.23, 1] }}
    >
      <span className={pillClass}>
        <Icon size={19} strokeWidth={1.5} />
      </span>
      <span className="fp-quick-label">{label}</span>
    </motion.button>
  );
}

import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '../../utils/usePrefersReducedMotion';
import './registration.css';

export function RegistrationBack({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <div className="fp-registration-back">
      <div className="fp-registration-width">
        <button type="button" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {label}
        </button>
      </div>
    </div>
  );
}

export function RegistrationHeading({ id, title, subtitle }: { id: string; title: string; subtitle: string }) {
  const reducedMotion = usePrefersReducedMotion();
  return (
    <header className="fp-registration-heading">
      <motion.div
        className="fp-registration-width"
        initial={reducedMotion ? false : { opacity: 0.8, x: 10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.19, ease: [0.22, 0.75, 0.23, 1] }}
      >
        <h1 id={id}>{title}</h1>
        <p>{subtitle}</p>
      </motion.div>
    </header>
  );
}

export function RegistrationDock({ children }: { children: ReactNode }) {
  return <footer className="fp-registration-dock"><div className="fp-registration-width">{children}</div></footer>;
}

export function RegistrationCard({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="fp-registration-card">
      <h2>{icon}{title}</h2>
      {children}
    </section>
  );
}

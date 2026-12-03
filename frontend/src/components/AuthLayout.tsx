import type { InputHTMLAttributes, ReactNode } from 'react';
import { ArrowLeft, Wallet } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import './auth.css';

export function AuthLayout({
  title,
  description,
  onBack,
  children,
}: {
  title: string;
  description: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="fp-auth">
      <header className="fp-auth-header">
        <a className="fp-home-brand" href="/" aria-label="Fiado Pro — início">
          <span>
            <Wallet size={23} strokeWidth={1.5} aria-hidden="true" />
          </span>
          Fiado Pro
        </a>
        {onBack && (
          <button className="fp-text-link" type="button" onClick={onBack}>
            <ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" />
            Entrar
          </button>
        )}
      </header>
      <motion.main
        key={title}
        className="fp-auth-main"
        initial={reduceMotion ? false : { opacity: 0.85, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.19, ease: [0.22, 0.75, 0.23, 1] }}
      >
        <div className="fp-auth-heading">
          <h1 className="fp-view-title">{title}</h1>
          <p>{description}</p>
        </div>
        {children}
      </motion.main>
    </div>
  );
}

export function AuthField({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="fp-auth-field">
      <span>{label}</span>
      <input className="fp-input" {...props} />
    </label>
  );
}

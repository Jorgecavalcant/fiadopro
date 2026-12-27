import { forwardRef, useEffect, useState, type InputHTMLAttributes } from 'react';
import { formatBrCurrencyInput, parseBrCurrencyInput } from '../utils/formatBr';

type DraftInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onCommit: (value: string) => void;
};

export const SplitItemNameInput = forwardRef<HTMLInputElement, DraftInputProps>(function SplitItemNameInput({ value, onCommit, ...props }, ref) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      {...props}
      ref={ref}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== value) onCommit(draft);
      }}
    />
  );
});

type QuantityInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number;
  onCommit: (value: number) => void;
};

export function SplitItemQuantityInput({ value, onCommit, ...props }: QuantityInputProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <input
      {...props}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = draft.trim() === '' ? 0 : Number.parseFloat(draft);
        if (Number.isFinite(next) && next !== value) onCommit(Math.max(0, next));
        else if (!Number.isFinite(next)) setDraft(String(value));
      }}
    />
  );
}

type PriceInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number;
  onCommit: (value: number) => void;
};

export function SplitItemPriceInput({ value, onCommit, ...props }: PriceInputProps) {
  const formatted = formatBrCurrencyInput(value);
  const [draft, setDraft] = useState(formatted);
  useEffect(() => setDraft(formatted), [formatted]);
  return (
    <input
      {...props}
      type="text"
      inputMode={props.inputMode ?? 'decimal'}
      autoComplete="off"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = parseBrCurrencyInput(draft) ?? 0;
        if (next !== value) onCommit(next);
        else setDraft(formatted);
      }}
    />
  );
}

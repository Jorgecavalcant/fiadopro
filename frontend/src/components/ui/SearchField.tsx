import { forwardRef } from 'react';
import { Search } from 'lucide-react';

export const SearchField = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (value: string) => void;
    label?: string;
  }
>(function SearchField({ value, onChange, label = 'Buscar' }, ref) {
  return (
    <label className="fp-search-field">
      <Search size={18} strokeWidth={1.5} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
});

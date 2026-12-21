export function Initials({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toLocaleUpperCase('pt-BR');

  return (
    <span className="fp-initials" aria-hidden="true">
      {initials}
    </span>
  );
}

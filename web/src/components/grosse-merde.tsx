/** Le nom affiché du titre DOFD (le code, l'API et les données gardent « dofd »). */
export const GROSSE_MERDE = "LA GROSSE MERDE";

export function Crottin({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <ellipse cx="16" cy="25" rx="13" ry="5.5" fill="#7a4f27" />
      <ellipse cx="16" cy="18.5" rx="9.5" ry="5" fill="#96642f" />
      <ellipse cx="16" cy="12.5" rx="6" ry="4.2" fill="#b07a3e" />
      <path d="M13 10c0-4 5-3 3.5-7 4 2 4 6 1.5 8z" fill="#c08a52" />
    </svg>
  );
}

import type { ReactNode } from "react";

/** Un choix parmi quelques-uns, tous visibles : le choisi est en blanc. */
export function Seg<T extends string>({
  label,
  options,
  valeur,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly (readonly [T, ReactNode])[];
  valeur: T;
  onChange: (valeur: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map(([cle, nom]) => (
        <button
          key={cle}
          type="button"
          disabled={disabled}
          aria-pressed={cle === valeur}
          onClick={() => onChange(cle)}
          className="seg inline-flex items-center gap-2"
        >
          {nom}
        </button>
      ))}
    </div>
  );
}

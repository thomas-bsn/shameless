import { CheckIcon, CrownIcon, PlayIcon, ShuffleIcon, SwordsIcon, TrophyIcon, UsersIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const REPERES = [
  ["joueurs", "Joueurs", UsersIcon],
  ["equipes", "Équipes", ShuffleIcon],
  ["capitaines", "Capitaines", CrownIcon],
  ["draft", "Draft", SwordsIcon],
  ["jeu", "En jeu", PlayIcon],
  ["resultat", "Résultat", TrophyIcon],
] as const;

export type Repere = (typeof REPERES)[number][0];

/** Où en est la soirée : la même barre du choix des joueurs au résultat. `action` : ce qui se place à droite. */
export function ReperesDeSoiree({ actuel, action }: { actuel: Repere; action?: ReactNode }) {
  const rang = REPERES.findIndex(([cle]) => cle === actuel);
  return (
    <div className="mx-auto flex min-h-15 max-w-7xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
      <ol aria-label="Où en est la soirée" className="flex min-w-0 items-center gap-1.5 text-[15px]">
        {REPERES.map(([cle, nom, Icone], i) => (
          <li
            key={cle}
            aria-current={i === rang ? "step" : undefined}
            className={cn("flex items-center gap-1.5", i === rang ? "font-semibold text-white" : i < rang ? "text-zinc-300" : "text-zinc-600")}
          >
            {i > 0 && <span aria-hidden className={cn("h-0.5 w-2 sm:w-5", i <= rang ? "bg-white" : "bg-trait")} />}
            {i < rang ? <CheckIcon aria-hidden className="size-4.5" /> : <Icone aria-hidden className="size-4.5" />}
            <span className={i === rang ? undefined : "sr-only lg:not-sr-only"}>{nom}</span>
          </li>
        ))}
      </ol>
      {action}
    </div>
  );
}

import { Compteur } from "@/components/replay/equipe-vive";
import { PhotoDeChampion } from "@/components/replay/evenement";
import { texteDuCote } from "@/components/replay/issue-de-moment";
import { type Lecteur, useInstant, usePistes } from "@/lib/lecteur-de-replay";
import type { Action } from "@/lib/regie";
import { type Cote, killsDuCote, placeA, type Replay } from "@/lib/replay";
import { cn } from "@/lib/utils";

/** Les joueurs de l'action, d'un seul côté : éteints quand ils sont morts, avec le score du combat. */
export function Acteurs({ replay, lecteur, action, side }: { replay: Replay; lecteur: Lecteur; action: Action; side: Cote }) {
  const pistes = usePistes(replay);
  const numeros = new Set(action.evenements.flatMap((e) => [e.tueur, e.victime, ...e.assistants]));
  const morts = useInstant(lecteur, ({ t }) => pistes.map((p) => (placeA(p, t)?.mort ? "1" : "0")).join(""));
  const kills = useInstant(lecteur, ({ t }) => killsDuCote(action.evenements, side, t));
  const joueurs = replay.joueurs.map((j, i) => ({ j, mort: morts[i] === "1" })).filter(({ j }) => j.side === side && numeros.has(j.joueur));
  return (
    <div className={cn("surgit pointer-events-none absolute top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1.5 sm:gap-2", side === "blue" ? "left-2 items-start sm:left-6" : "right-2 items-end sm:right-6")}>
      {action.kills.blue + action.kills.red > 0 && <span className={cn("titre text-4xl sm:text-7xl", texteDuCote(side))}><Compteur valeur={kills} /></span>}
      <ul aria-label={side === "blue" ? "Bleus dans l'action" : "Rouges dans l'action"} className="flex flex-col gap-1.5 sm:gap-2">
        {joueurs.map(({ j, mort }) => (
          <li key={j.joueur} className={cn("relative size-9 -skew-x-[7deg] overflow-hidden border-b-3 transition-opacity duration-500 sm:size-13", side === "blue" ? "border-bleu" : "border-rouge", mort && "opacity-45")}>
            <PhotoDeChampion joueur={j} className={cn("size-full scale-125 skew-x-[7deg] transition-[filter] duration-500", mort && "brightness-50 grayscale")} />
            <span className="sr-only">{j.prenom}{mort && ", mort"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

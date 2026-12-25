import { CrownIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Schemas } from "@/api/client";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { LogoDuCost } from "@/components/rank";
import { costTier, points } from "@/lib/cost";
import { parRole } from "@/lib/picker";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Participant = Schemas["GameParticipantDto"];

export const roleLabels: Record<NonNullable<Schemas["Role"]>, string> = {
  Top: "Top",
  Jungle: "Jungle",
  Mid: "Mid",
  Adc: "ADC",
  Support: "Support",
};

/** Le visage d'un joueur d'une Équipe : son champion favori, son nom, son rôle et son cost. */
export function CarteDeJoueur({ joueur, couronne = false, children }: { joueur: Participant; couronne?: boolean; children?: ReactNode }) {
  const cost = joueur.cost ?? 0;
  return (
    <span className="relative block size-full overflow-hidden rounded-lg">
      <PortraitJoueur playerId={joueur.playerId} prenom={joueur.prenom} />
      <span className="absolute inset-0 bg-linear-to-t from-black to-transparent to-60%" />
      {couronne && (
        <span className="absolute top-1.5 left-1.5 flex size-7 items-center justify-center rounded-md bg-or text-black">
          <CrownIcon aria-label="Capitaine" className="size-4.5" />
        </span>
      )}
      <span className="absolute inset-x-2 bottom-2">
        <span className="titre block truncate text-[clamp(18px,2.2vw,30px)]">{joueur.prenom}</span>
        <span className="mt-1 flex items-center gap-1.5 text-sm">
          {joueur.role && (
            <>
              <span aria-hidden>
                <IconeRole role={joueur.role} className="size-4" />
              </span>
              <span className="sr-only">{roleLabels[joueur.role]}</span>
            </>
          )}
          <LogoDuCost tier={costTier(cost)} className="size-6 max-sm:hidden" />
          <span className={cn("titre text-lg", costTierTexte[costTier(cost)])}>{costTier(cost)}</span>
          <span className="chiffre hidden text-xs text-zinc-300 sm:inline">{cost.toFixed(1)}</span>
        </span>
      </span>
      {children}
    </span>
  );
}

/**
 * Une Équipe et ses joueurs, du top au support quand les rôles sont attribués. Sert au Picker et aux pages de la Série.
 * `surJoueur` : ce qui se pose sur la carte d'un joueur (le bouton de la couronne, le tirage du rôle).
 */
export function TeamCard({
  equipe,
  players,
  cost,
  capitaine,
  highlighted = false,
  places = false,
  surJoueur,
}: {
  equipe: "A" | "B";
  players: Participant[];
  /** Le cost total de l'Équipe, affiché quand il est fourni. */
  cost?: number;
  /** Le capitaine, marqué d'une couronne. */
  capitaine?: number | null;
  highlighted?: boolean;
  /** Montre les places encore vides, pendant la Draft. */
  places?: boolean;
  surJoueur?: (joueur: Participant, rang: number) => ReactNode;
}) {
  const ranges = parRole(players);
  return (
    <div
      role="group"
      aria-label={`Équipe ${equipe}`}
      className={cn("flex flex-col gap-2 rounded-xl transition-colors", places && "p-3", highlighted ? "bg-plan2" : places && "bg-plan")}
    >
      <div className="flex items-end justify-between">
        <h2 className="titre text-4xl">Équipe {equipe}</h2>
        {cost !== undefined && <span className="titre text-4xl">{points(cost)}</span>}
      </div>
      <ul className="grid grid-cols-5 gap-1.5">
        {ranges.map((p, i) => (
          <li key={p.playerId} className="relative aspect-[5/9]">
            <CarteDeJoueur joueur={p} couronne={p.playerId === capitaine} />
            {surJoueur?.(p, i)}
          </li>
        ))}
        {places &&
          Array.from({ length: Math.max(0, 5 - ranges.length) }, (_, i) => (
            <li key={`vide-${i}`} aria-hidden className={cn("aspect-[5/9] rounded-lg bg-fond", highlighted && i === 0 && "pouls ring-2 ring-white")} />
          ))}
      </ul>
    </div>
  );
}

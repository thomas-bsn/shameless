import type { ReactNode } from "react";
import type { Side } from "@/components/game-equipe-table";
import type { IconeDeMesure } from "@/components/icones-de-jeu/icones-de-mesure";
import { useGlisse } from "@/lib/use-glisse";
import { cn } from "@/lib/utils";

/** Une barre penchée qui se remplit à l'entrée, puis glisse vers sa nouvelle valeur. Décorative : la valeur est écrite à côté. */
export function Barre({ part, versLaGauche = false, className }: { part: number; versLaGauche?: boolean; className?: string }) {
  return (
    <svg aria-hidden className={cn("block h-1.5 w-full -skew-x-[20deg] bg-white/10 text-white", versLaGauche && "-scale-x-100", className)}>
      <rect width={`${Math.min(1, Math.max(0, part)) * 100}%`} height="100%" className="remplit fill-current transition-[width] duration-500 ease-sec" />
    </svg>
  );
}

/** Un nombre qui monte depuis zéro à l'entrée, puis glisse vers sa nouvelle valeur. */
export function Compteur({ valeur, format = (v) => String(Math.round(v)), attente }: { valeur: number; format?: (v: number) => string; attente?: number }) {
  const [vu] = useGlisse([valeur], { duree: 900, depuis: 0, attente });
  return <>{format(vu!)}</>;
}

export interface Camp {
  side: Side;
  valeur: number | null;
  texte: ReactNode;
}

const FOND: Record<Side, string> = { blue: "text-bleu", red: "text-rouge" };

/** Une mesure disputée par deux camps : les barres partent du centre, celle du vainqueur garde sa couleur. */
export function Affrontement({
  nom,
  Icone,
  gauche,
  droite,
  neutre = false,
}: {
  nom: string;
  Icone: IconeDeMesure;
  gauche: Camp;
  droite: Camp;
  /** Personne ne gagne : la mesure n'a pas de bon sens, ou un total est incomplet. */
  neutre?: boolean;
}) {
  const connues = gauche.valeur != null && droite.valeur != null;
  const max = Math.max(gauche.valeur ?? 0, droite.valeur ?? 0) || 1;
  const perd = (moi: Camp, lui: Camp) => !neutre && connues && moi.valeur! < lui.valeur!;
  const camps = [
    { ...gauche, perdu: perd(gauche, droite), aGauche: true },
    { ...droite, perdu: perd(droite, gauche), aGauche: false },
  ];
  const texte = ({ side, texte, perdu, aGauche }: (typeof camps)[number]) => (
    <span
      data-gagne={!neutre && connues && !perdu && gauche.valeur !== droite.valeur ? "" : undefined}
      className={cn("titre whitespace-nowrap transition-colors", perdu ? "text-2xl text-doux" : cn("text-3xl", FOND[side]), !aGauche && "text-right")}
    >
      {texte}
    </span>
  );
  return (
    <div role="group" aria-label={nom} className="flex flex-col gap-2">
      <div className="grid h-7 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-baseline gap-3">
        {texte(camps[0]!)}
        <span className="flex gap-2 text-sm text-zinc-300">
          <Icone aria-hidden className="size-4 translate-y-0.5 text-doux" />
          {nom}
        </span>
        {texte(camps[1]!)}
      </div>
      <div className="grid grid-cols-2 gap-1">
        {camps.map((c) => (
          <Barre key={c.side} part={(c.valeur ?? 0) / max} versLaGauche={c.aGauche} className={cn("h-2.5", c.perdu ? "text-white/35" : FOND[c.side])} />
        ))}
      </div>
    </div>
  );
}

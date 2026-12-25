import { SkullIcon } from "lucide-react";
import { IconeObjectif, type Objectif } from "@/components/icones-de-jeu/icone-objectif";
import { carreUrl } from "@/lib/images-de-champion";
import { ELEMENTS } from "@/lib/objectifs";
import type { EvenementDeReplay, JoueurDeReplay } from "@/lib/replay";
import { cn } from "@/lib/utils";

/** L'icône de chaque détail ; Riot n'en fournit pas pour Atakhan ni pour un objectif inconnu. */
export const DETAIL_VERS_OBJECTIF: Partial<Record<string, Objectif>> = {
  dragon: "dragon",
  baron: "baron",
  herald: "heraut",
  grubs: "larve",
  tour: "tourelle",
  inhibiteur: "inhibiteur",
};

/** L'icône d'un dragon selon son élément. */
export const iconeDElement = (element: string) => `https://raw.communitydragon.org/latest/game/assets/ux/minimap/icons/dragon_${ELEMENTS[element]!.icone}.png`;

export function IconeDEvenement({ evenement, className }: { evenement: EvenementDeReplay; className?: string }) {
  if (evenement.detail === "dragon" && ELEMENTS[evenement.element ?? ""]) return <img src={iconeDElement(evenement.element!)} alt="" className={cn("size-5", className)} />;
  const objectif = evenement.detail && DETAIL_VERS_OBJECTIF[evenement.detail];
  if (!objectif) return <SkullIcon aria-hidden className={cn("size-5 text-doux", className)} />;
  return (
    <span aria-hidden className="contents">
      <IconeObjectif objectif={objectif} equipe={evenement.side === "red" ? 200 : 100} className={className} />
    </span>
  );
}

/** Le carré d'un champion, décoratif : le prénom est toujours écrit à côté. À défaut de champion, l'initiale. */
export function PhotoDeChampion({ joueur, className }: { joueur: JoueurDeReplay; className?: string }) {
  if (joueur.championId) return <img src={carreUrl(joueur.championId)} alt="" className={cn("object-cover", className)} />;
  return (
    <span aria-hidden className={cn("titre flex items-center justify-center bg-plan2 text-2xl", className)}>
      {joueur.prenom[0]}
    </span>
  );
}

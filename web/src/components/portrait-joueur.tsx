import { useState } from "react";
import { fondDesInitiales, initiales } from "@/components/avatar-joueur";
import { portraitUrl, splashUrl } from "@/lib/images-de-champion";
import { useJoueurs } from "@/lib/use-joueurs";
import { cn } from "@/lib/utils";

/**
 * L'image d'un Joueur, qui remplit son cadre : l'illustration de son champion (celui de la game, sinon son plus
 * joué), à défaut sa photo, à défaut ses initiales. En grand, sa bannière choisie passe devant son plus joué. Décorative : le nom est toujours écrit à côté.
 */
export function PortraitJoueur({
  playerId,
  prenom,
  champion,
  large = false,
  className,
}: {
  playerId?: number;
  prenom: string;
  champion?: string | null;
  /** L'illustration en largeur, pour un grand cadre. */
  large?: boolean;
  className?: string;
}) {
  const joueur = useJoueurs().get(playerId ?? -1);
  const [enEchec, setEnEchec] = useState<string[]>([]);
  const id = champion ?? joueur?.championFavori;
  const url = [large && !champion && joueur?.banniereUrl, id && (large ? splashUrl(id) : portraitUrl(id)), joueur?.avatarUrl].find(
    (u) => u && !enEchec.includes(u),
  );

  if (!url) {
    return (
      <span aria-hidden className={cn("portrait flex items-center justify-center bg-plan2", fondDesInitiales(prenom), className)}>
        <span className="titre text-5xl text-white/40">{initiales(prenom)}</span>
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      onError={() => setEnEchec((l) => [...l, url])}
      // Une photo de profil est trop petite pour un grand cadre : floue, elle ne donne que sa couleur.
      className={cn("portrait", large && url === joueur?.avatarUrl && "scale-125 blur-2xl", className)}
    />
  );
}

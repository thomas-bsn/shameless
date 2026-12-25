import { Link } from "@tanstack/react-router";
import { ChevronsDownUpIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import type { Schemas } from "@/api/client";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { RankIcon } from "@/components/rank";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { anime } from "@/lib/anime";
import { matchesPlayerOrRole } from "@/lib/players";
import { rankLabel, tierName } from "@/lib/ranks";
import { displayRank, groupBySoloQTier, soloQLevel } from "@/lib/soloq";
import { useLargeur } from "@/lib/use-largeur";

type Joueur = Schemas["PlayerDto"];

/** Une lame et son écart, puis la tête du rang et les marges, en pixels : de quoi compter les lames d'une ligne. */
const LAME_PX = 118;
const TETE_PX = 190;

/** Les Joueurs par rang SoloQ, le plus haut en premier. Un rang trop plein se ferme sur « +8 », et s'agrandit pour y chercher quelqu'un. */
export function TierListSoloQ({ joueurs, recherche }: { joueurs: Joueur[]; recherche: string }) {
  const place = Math.max(3, Math.floor((useLargeur() - TETE_PX) / LAME_PX));
  const rangs = groupBySoloQTier(joueurs.filter((j) => matchesPlayerOrRole(j, recherche)));

  // Le niveau du groupe entier : la recherche ne le change pas.
  const mediane = soloQLevel(joueurs)?.median;

  if (rangs.length === 0) return <p className="titre px-3 pt-16 text-center text-5xl">Personne ne correspond</p>;
  return (
    <div className="flex flex-col gap-1.5 overflow-hidden pt-4 pb-20">
      {mediane && (
        <p className="flex flex-wrap items-center gap-x-3 px-3 pb-2 sm:px-6">
          <span className="text-doux">Médiane du groupe</span>
          <RankIcon tier={mediane.tier} className="size-10" />
          <strong className="titre text-4xl text-or">{rankLabel(mediane.tier, mediane.division, mediane.lp)}</strong>
          <span className="text-doux max-sm:hidden">la moitié des joueurs classés est au-dessus</span>
        </p>
      )}
      {rangs.map(({ tier, players }) => (
        <Rang key={tier} tier={tier} joueurs={players} place={place} mediane={tier === mediane?.tier} />
      ))}
    </div>
  );
}

function Rang({ tier, joueurs, place, mediane }: { tier: string; joueurs: Joueur[]; place: number; mediane: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const nom = tierName(tier);
  const deborde = joueurs.length > place;
  const agrandi = ouvert && deborde;
  const vus = agrandi ? joueurs.filter((j) => matchesPlayerOrRole(j, recherche)) : deborde ? joueurs.slice(0, place - 1) : joueurs;
  const basculer = (suivant: boolean) =>
    anime(() => {
      setOuvert(suivant);
      setRecherche("");
    });

  return (
    <section aria-label={`Rang ${nom}`} className="surgit relative flex min-h-38 overflow-hidden bg-plan">
      <div aria-hidden className="absolute inset-0 brightness-35">
        <PortraitJoueur large playerId={joueurs[0]!.id} prenom={joueurs[0]!.prenom} />
      </div>
      <div className="absolute inset-0 bg-linear-to-r from-fond to-transparent" />
      <div className="relative -ml-5 flex w-36 shrink-0 -skew-x-[7deg] flex-col items-center justify-center bg-plan2 pl-4 sm:w-42">
        <RankIcon tier={tier} className="size-18 skew-x-[7deg]" />
        <h2 className="titre skew-x-[7deg] text-2xl">{nom}</h2>
        {mediane && <span className="mt-1 skew-x-[7deg] rounded-sm bg-or px-2 text-sm font-semibold text-black">Médiane</span>}
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-3 py-1.5 pr-4 pl-4">
        {agrandi && (
          <div className="flex flex-wrap items-center gap-2 pl-2">
            <div className="relative">
              <SearchIcon aria-hidden className="pointer-events-none absolute top-3 left-3.5 size-5 text-doux" />
              <Input
                type="search"
                autoFocus
                aria-label={`Chercher dans ${nom}`}
                placeholder={`Chercher dans ${nom}`}
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                className="w-60 pl-11"
              />
            </div>
            <Button variant="outline" onClick={() => basculer(false)}>
              <ChevronsDownUpIcon />
              Réduire
            </Button>
          </div>
        )}
        {vus.length === 0 && <p className="pl-2 text-zinc-300">Personne dans ce rang.</p>}
        <ul className="flex flex-wrap gap-1.5">
          {vus.map((j) => (
            <li key={j.id}>
              <Lame joueur={j} />
            </li>
          ))}
          {deborde && !agrandi && (
            <li>
              <button
                type="button"
                aria-label={`Voir les ${joueurs.length} joueurs ${nom}`}
                onClick={() => basculer(true)}
                className="titre h-35 w-28 -skew-x-[7deg] bg-plan2 text-4xl transition-colors hover:bg-white hover:text-black"
              >
                <span className="block skew-x-[7deg]">+{joueurs.length - vus.length}</span>
              </button>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function Lame({ joueur }: { joueur: Joueur }) {
  const rang = displayRank(joueur);
  // Le rang est déjà écrit en tête de ligne : restent la division et les LP.
  const detail = rankLabel(rang.tier, rang.division, rang.lp).replace(tierName(rang.tier), "").replace(/^[ ·]+/, "");
  return (
    <Link
      to="/joueurs/$playerId"
      params={{ playerId: String(joueur.id) }}
      className="group relative block h-35 w-28 -skew-x-[7deg] overflow-hidden bg-plan2 outline-offset-[-3px]"
    >
      <span className="absolute inset-y-0 -inset-x-4 skew-x-[7deg]">
        <PortraitJoueur playerId={joueur.id} prenom={joueur.prenom} className="transition-[scale] duration-500 group-hover:scale-110" />
      </span>
      <span className="absolute inset-0 bg-linear-to-t from-black via-black/30 to-transparent" />
      <span className="absolute right-1 bottom-1.5 left-3 skew-x-[7deg]">
        <span className="titre block truncate text-2xl">{joueur.prenom}</span>
        {detail && <span className="block truncate text-xs text-zinc-300">{detail}</span>}
        {rang.isPeak && <span className="block truncate text-xs text-zinc-300">peak{joueur.peakSeason && ` ${joueur.peakSeason}`}</span>}
      </span>
    </Link>
  );
}

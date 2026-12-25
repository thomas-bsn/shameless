import { Link } from "@tanstack/react-router";
import { ChevronsDownUpIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import type { Schemas } from "@/api/client";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { RankIcon } from "@/components/rank";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { anime } from "@/lib/anime";
import { matchesPlayerOrRole } from "@/lib/players";
import { rankLabel, roleDeJeu, tierName } from "@/lib/ranks";
import { displayRank, groupBySoloQTier, type Rank, rankScore, soloQLevel } from "@/lib/soloq";
import { useLargeur } from "@/lib/use-largeur";

type Joueur = Schemas["PlayerDto"];

/** La médiane du groupe : son rang, et le premier joueur qui n'est pas au-dessus. */
interface Mediane {
  rang: string;
  avant: number;
}

/** Une lame et son écart, puis la tête du rang et les marges, en pixels : de quoi compter les lames d'une ligne. */
const LAME_PX = 118;
const TETE_PX = 190;

/** Les Joueurs par rang SoloQ, le plus haut en premier. Un rang trop plein se ferme sur « +8 », et s'agrandit pour y chercher quelqu'un. */
export function TierListSoloQ({ joueurs, recherche }: { joueurs: Joueur[]; recherche: string }) {
  const place = Math.max(3, Math.floor((useLargeur() - TETE_PX) / LAME_PX));
  const rangs = groupBySoloQTier(joueurs.filter((j) => matchesPlayerOrRole(j, recherche)));

  // Le niveau du groupe entier : la recherche ne le change pas.
  const mediane = soloQLevel(joueurs)?.median;
  const score = ({ tier, division, lp }: { tier: string; division: number | null; lp: number | null }) => rankScore(tier, division, lp);
  const sous = mediane && rangs.flatMap((r) => r.players).find((j) => score(displayRank(j)) <= score(mediane));
  const repere = sous && { rang: rankLabel(mediane.tier, mediane.division, mediane.lp), avant: sous.id };

  if (rangs.length === 0) return <p className="titre px-3 pt-16 text-center text-5xl">Personne ne correspond</p>;
  return (
    <div className="flex flex-col gap-1.5 overflow-hidden pt-4 pb-20">
      {rangs.map(({ tier, players }) => (
        <Rang key={tier} tier={tier} joueurs={players} place={place} mediane={players.some((j) => j.id === repere?.avant) ? repere : undefined} />
      ))}
      {mediane && <PostItMediane {...mediane} />}
    </div>
  );
}

function Rang({ tier, joueurs, place, mediane }: { tier: string; joueurs: Joueur[]; place: number; mediane?: Mediane }) {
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
            <li key={j.id} className="relative">
              {mediane?.avant === j.id && <RepereMediane rang={mediane.rang} />}
              <Lame joueur={j} />
            </li>
          ))}
          {deborde && !agrandi && (
            <li className="relative">
              {mediane && !vus.some((j) => j.id === mediane.avant) && <RepereMediane rang={mediane.rang} />}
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

/** Collé au bord de l'écran, il suit le défilement : le rang médian, et ce qu'il veut dire. */
function PostItMediane({ tier, division, lp }: Rank) {
  return (
    <aside aria-label="Médiane du groupe" className="fixed right-3 bottom-3 z-20 flex max-w-60 rotate-2 items-center gap-3 rounded-sm border-t-4 border-or bg-plan2 px-4 py-3 shadow-2xl max-sm:gap-2 max-sm:px-3 max-sm:py-2 sm:right-6 sm:bottom-6">
      <RankIcon tier={tier} className="size-11 shrink-0 max-sm:size-8" />
      <div>
        <p className="text-xs text-doux">Médiane du groupe</p>
        <p className="titre text-2xl text-or max-sm:text-xl">{rankLabel(tier, division, lp)}</p>
        <p className="mt-1 text-xs text-zinc-300 max-sm:hidden">La moitié des joueurs classés est au-dessus.</p>
      </div>
    </aside>
  );
}

/** Un trait fin dans l'écart entre deux lames : à sa gauche, la moitié des joueurs classés. */
function RepereMediane({ rang }: { rang: string }) {
  return (
    <span className="scene pointer-events-none absolute inset-y-0 -left-1 z-10 -skew-x-[7deg] border-l-2 border-or pt-2">
      <span className="text-xs text-white drop-shadow-[0_0_2px_#000] [writing-mode:vertical-rl]">
        Médiane<span className="sr-only"> du groupe : {rang}</span>
      </span>
    </span>
  );
}

function Lame({ joueur }: { joueur: Joueur }) {
  const rang = displayRank(joueur);
  const role = roleDeJeu(joueur.mainRole);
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
        <span className="flex items-center gap-1.5">
          <span className="titre truncate text-2xl">{joueur.prenom}</span>
          {role && <IconeRole role={role} className="size-4.5 brightness-200 grayscale drop-shadow-[0_0_3px_#000]" />}
        </span>
        {detail && <span className="block truncate text-xs text-zinc-300">{detail}</span>}
        {rang.isPeak && <span className="block truncate text-xs text-zinc-300">peak{joueur.peakSeason && ` ${joueur.peakSeason}`}</span>}
      </span>
    </Link>
  );
}

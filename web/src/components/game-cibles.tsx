import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CrownIcon } from "lucide-react";
import type { Schemas } from "@/api/client";
import { Barre, Compteur } from "@/components/affrontement";
import type { Participant, Side } from "@/components/game-equipe-table";
import { sidesOf } from "@/components/game-scoreboard";
import { BadgeDeTitre } from "@/components/icones-de-jeu/badge-de-titre";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { AXES, ORDRE_DES_AXES } from "@/components/note-du-joueur";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useChampions } from "@/lib/draft-champions-queries";
import { roleJoue, titreDeBadge } from "@/lib/game";
import { sideBorderClass } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

/**
 * Les dix emplacements, du centre vers l'extérieur : 1 au centre, 3 sur le premier anneau, 6 sur le second.
 * Les positions sont écrites en classes Tailwind (centre de la pastille, en % de la cible) : le style en ligne est interdit.
 */
const EMPLACEMENTS = [
  { anneau: 0, classe: "left-[50%] top-[50%]" },
  { anneau: 1, classe: "left-[50%] top-[21%]" },
  { anneau: 1, classe: "left-[74.2%] top-[63%]" },
  { anneau: 1, classe: "left-[25.8%] top-[63%]" },
  { anneau: 2, classe: "left-[72.9%] top-[14.8%]" },
  { anneau: 2, classe: "left-[92%] top-[50%]" },
  { anneau: 2, classe: "left-[72.9%] top-[85.2%]" },
  { anneau: 2, classe: "left-[27.1%] top-[85.2%]" },
  { anneau: 2, classe: "left-[8%] top-[50%]" },
  { anneau: 2, classe: "left-[27.1%] top-[14.8%]" },
];

/** Les disques de la cible, du plus grand au plus petit. */
const DISQUES = ["inset-0", "inset-[17%]", "inset-[34%]"];

interface Place {
  joueur: Participant;
  side: Side;
  anneau: number;
  classe: string;
}

/** Les joueurs notés, du meilleur au moins bon, chacun sur l'emplacement de sa place. */
function placer(game: Schemas["GameRecapResponse"]): Place[] {
  return sidesOf(game)
    .flatMap((s) => s.players.map((joueur) => ({ joueur, side: s.side })))
    .filter((p) => p.joueur.place != null)
    .sort((a, b) => a.joueur.place! - b.joueur.place!)
    .slice(0, EMPLACEMENTS.length)
    .map((p, i) => ({ ...p, ...EMPLACEMENTS[i]! }));
}

/** La vue en cibles : le meilleur de la game au centre, les moins bonnes notes vers l'extérieur, et le profil du joueur choisi. */
export function VueEnCibles({ game }: { game: Schemas["GameRecapResponse"] }) {
  const [choisi, choisir] = useState<number | null>(null);
  const places = placer(game);
  const courant = places.find((p) => p.joueur.playerId === choisi) ?? places[0];

  if (!courant) {
    return (
      <Alert>
        <AlertDescription>
          <strong>Pas de notes pour cette game.</strong> Les joueurs ne sont placés sur la cible que d'après leur note, et
          cette game n'en a pas (résultat saisi à la main, ou stats absentes).
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="@container flex flex-col gap-5">
      <div className="grid gap-5 @min-[48rem]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section role="group" aria-label="Cibles" className="relative mx-auto aspect-square w-full max-w-xl">
          {DISQUES.map((classe) => (
            <span key={classe} aria-hidden className={cn("croise absolute rounded-full bg-white/[0.035]", classe)} />
          ))}
          <span aria-hidden className="onde-du-premier absolute inset-[34%] rounded-full border-2 border-or" />
          {places.map((p) => (
            <Pastille key={p.joueur.playerId} place={p} choisie={p === courant} onChoisir={() => choisir(p.joueur.playerId)} />
          ))}
        </section>
        <Profil place={courant} />
      </div>
      <div
        role="group"
        aria-label="Légende"
        className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-doux"
      >
        <span className="flex items-center gap-1.5">
          <span className={cn("size-3 rounded-full border-2", sideBorderClass("blue"))} /> Équipe bleue
        </span>
        <span className="flex items-center gap-1.5">
          <span className={cn("size-3 rounded-full border-2", sideBorderClass("red"))} /> Équipe rouge
        </span>
        <span className="flex items-center gap-1.5">
          <BadgeDeTitre titre="MVP" /> meilleure note des gagnants
        </span>
        <span className="flex items-center gap-1.5">
          <BadgeDeTitre titre="ACE" /> meilleure note des perdants
        </span>
      </div>
    </div>
  );
}

/** Un joueur sur la cible : l'arc autour de son portrait se remplit jusqu'à sa note. */
function Pastille({ place, choisie, onChoisir }: { place: Place; choisie: boolean; onChoisir: () => void }) {
  const { joueur, side, anneau, classe } = place;
  const centre = anneau === 0;
  const titre = titreDeBadge(joueur.badge);
  const note = joueur.performance?.note;

  return (
    <div data-anneau={anneau} className={cn("absolute z-1 -translate-x-1/2 -translate-y-1/2", classe)}>
      <button
        type="button"
        aria-pressed={choisie}
        onClick={onChoisir}
        data-equipe={side}
        data-place={joueur.place}
        className={cn("cible-place group flex w-18 flex-col items-center rounded-lg text-center sm:w-24", centre ? "gap-4" : "gap-2.5")}
      >
        <span
          className={cn(
            "relative transition-transform duration-300 ease-sec group-hover:scale-108 group-aria-pressed:scale-108",
            centre ? "size-20 sm:size-30" : "size-12 sm:size-17",
          )}
        >
          <IconeChampion championId={joueur.championId} className="absolute inset-[8%] size-[84%] rounded-full bg-muted" />
          <svg aria-hidden viewBox="0 0 100 100" className={cn("absolute inset-0 size-full -rotate-90 fill-none", side === "red" ? "stroke-rouge" : "stroke-bleu")}>
            <circle cx="50" cy="50" r="47" strokeWidth="6" className="stroke-gris" />
            {note != null && <circle cx="50" cy="50" r="47" strokeWidth="6" pathLength="100" strokeDasharray={`${note} 100`} className="arc" />}
          </svg>
          {titre && <BadgeDeTitre titre={titre} className="absolute -top-2.5 left-1/2 -translate-x-1/2" />}
          {note != null && (
            <span className={cn("titre absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded bg-fond px-1.5 pt-0.5", centre ? "-bottom-2.5 text-2xl sm:text-4xl" : "-bottom-2 text-base sm:text-xl")}>
              {centre && <CrownIcon aria-hidden className="size-4 fill-or text-or sm:size-5" />}
              <Compteur valeur={note} attente={Math.max(0, 10 - joueur.place!) * 90} />
            </span>
          )}
        </span>
        <span className="max-w-full truncate text-xs font-medium text-zinc-300 group-hover:text-white group-aria-pressed:font-semibold group-aria-pressed:text-white sm:text-sm">{joueur.prenom}</span>
      </button>
    </div>
  );
}

/** Ce qui fait la note du joueur choisi : ses axes mesurés, qui glissent d'un joueur à l'autre. */
function Profil({ place: { joueur, side } }: { place: Place }) {
  const champion = useChampions().data?.find((c) => c.id === joueur.championId);
  const role = roleJoue(joueur);
  const axes = joueur.impact?.faceAFace?.axes ?? [];
  const mesures = ORDRE_DES_AXES.flatMap((id) => axes.filter((a) => a.axe === id));

  return (
    <section aria-label={`Performance de ${joueur.prenom}`} className="scene relative flex min-h-116 flex-col justify-end overflow-hidden rounded-lg bg-black">
      <div key={joueur.playerId} aria-hidden className="croise absolute inset-0">
        <PortraitJoueur large playerId={joueur.playerId} prenom={joueur.prenom} champion={joueur.championId} className="zoom-lent h-3/4 object-[50%_20%]" />
        <span className="absolute inset-0 bg-linear-to-b from-black/10 via-black/75 via-55% to-black to-75%" />
      </div>
      <div className="relative flex flex-col gap-4 p-5">
        <div className="flex items-end justify-between gap-3">
          <div key={joueur.playerId} className="surgit min-w-0">
            <p className="flex items-center gap-1.5 text-sm text-zinc-200">
              {joueur.place === 1 && <CrownIcon aria-hidden className="size-4 fill-or text-or" />}
              {joueur.place === 1 ? "Meilleure note de la game" : `${joueur.place}e note de la game`}
            </p>
            <h2 className="titre truncate py-1 text-5xl">{joueur.prenom}</h2>
            <p className="flex items-center gap-1.5 text-sm text-zinc-300">
              {role && <IconeRole role={role} className="size-4" />}
              {champion?.name ?? joueur.championId}
            </p>
          </div>
          {joueur.performance && (
            <p aria-label={`Note ${Math.round(joueur.performance.note)} sur 100`} className="titre text-8xl">
              <Compteur valeur={joueur.performance.note} />
            </p>
          )}
        </div>
        {mesures.length > 0 && (
          <ul className="flex flex-col gap-3">
            {mesures.map(({ axe, score }) => {
              const { nom, icone: Icone } = AXES[axe];
              return (
                <li key={axe} aria-label={`${nom} : ${score} sur 100`} className="grid grid-cols-[1.25rem_5.5rem_minmax(0,1fr)_1.75rem] items-center gap-2 text-sm">
                  <Icone aria-hidden className="size-4.5 text-zinc-300" />
                  <span>{nom}</span>
                  <Barre part={score / 100} className={cn("h-2", side === "red" ? "text-rouge" : "text-bleu")} />
                  <span className="titre text-right text-xl">{score}</span>
                </li>
              );
            })}
          </ul>
        )}
        <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.playerId) }} className="btn creux">
          Voir sa fiche
        </Link>
      </div>
    </section>
  );
}

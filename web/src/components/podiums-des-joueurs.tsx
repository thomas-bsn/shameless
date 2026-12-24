import { Link } from "@tanstack/react-router";
import { CrownIcon } from "lucide-react";
import { type Schemas } from "@/api/client";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { cn } from "@/lib/utils";

/** Sous ce nombre de games, un pourcentage de victoires ne veut rien dire. */
export const GAMES_POUR_ETRE_CLASSE = 10;

const versLaFiche = (playerId: number) => ({ to: "/joueurs/$playerId", params: { playerId: String(playerId) } }) as const;
const PLACES = ["Premier", "Deuxième", "Troisième"];

/** Les victoires en customs : un podium, puis les suivants avec leurs games gagnées et perdues. */
export function Victoires({ lignes }: { lignes: Schemas["LigneClassement5v5"][] }) {
  const classes = lignes
    .filter((l) => l.gamesJouees >= GAMES_POUR_ETRE_CLASSE && l.winrate !== null)
    .sort((a, b) => b.winrate! - a.winrate! || b.gamesJouees - a.gamesJouees);
  const minimum = <p className="text-doux">Il faut {GAMES_POUR_ETRE_CLASSE} games pour être classé.</p>;
  if (classes.length === 0) {
    return (
      <div className="flex flex-col gap-2 py-10">
        <p className="titre text-5xl">Personne n'est encore classé</p>
        {minimum}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <ol aria-label="Podium des victoires" className="podium">
        {classes.slice(0, 3).map((l, i) => (
          <li key={l.playerId} className={`p${i + 1}`}>
            <Link {...versLaFiche(l.playerId)} className="lame-podium">
              <PortraitJoueur large playerId={l.playerId} prenom={l.prenom} className="image" />
              <span className="dans">
                <span className="block">
                  <span className="flex items-center gap-2 text-lg">
                    {i === 0 && <CrownIcon aria-hidden className="size-6 text-or" />}
                    {PLACES[i]}
                  </span>
                  <span className="titre pourcent block">
                    {Math.round(l.winrate!)}
                    <small> %</small>
                  </span>
                  <span className="titre block truncate text-[clamp(24px,3.4vw,48px)]">{l.prenom}</span>
                  <span className="mt-1 block text-zinc-200">
                    {l.victoires} victoires en {l.gamesJouees} games
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {classes.length > 3 && (
        <ol start={4} aria-label="Suite du classement" className="grid gap-x-8 gap-y-1.5 lg:grid-cols-2">
          {classes.slice(3, 11).map((l, i) => (
            <li key={l.playerId}>
              <Link {...versLaFiche(l.playerId)} className="surgit flex items-center gap-3 rounded-lg bg-plan p-2 pr-4 hover:bg-plan2">
                <span className="titre w-8 text-center text-2xl text-doux">{i + 4}</span>
                <Vignette playerId={l.playerId} prenom={l.prenom} />
                <span className="w-24 truncate font-semibold">{l.prenom}</span>
                <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <span className="sr-only">
                    {l.victoires} victoires, {l.defaites} défaites
                  </span>
                  <span aria-hidden className="chiffre w-6 text-right text-sm text-vert">{l.victoires}</span>
                  <progress
                    aria-hidden
                    value={l.victoires}
                    max={l.gamesJouees}
                    className="hidden h-2.5 min-w-0 flex-1 appearance-none overflow-hidden rounded-full sm:block [&::-moz-progress-bar]:bg-vert [&::-webkit-progress-bar]:bg-rouge/60 [&::-webkit-progress-value]:bg-vert"
                  />
                  <span aria-hidden className="chiffre w-6 text-sm text-rouge">{l.defaites}</span>
                </span>
                <span className="titre w-16 text-right text-2xl">{Math.round(l.winrate!)} %</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {minimum}
    </div>
  );
}

const Vignette = ({ playerId, prenom }: { playerId: number; prenom: string }) => (
  <span className="relative size-11 shrink-0 overflow-hidden rounded-md">
    <PortraitJoueur playerId={playerId} prenom={prenom} />
  </span>
);

/** Le Hall de la Honte : un crottin par titre. Le premier a droit à toute la place, et à sa pluie. */
export function HallDeLaHonte({ joueurs }: { joueurs: Schemas["LigneHallDeLaHonte"][] }) {
  const [roi, ...autres] = joueurs;
  if (!roi) {
    return (
      <div className="flex flex-col items-start gap-2 py-10">
        <Crottin className="size-20" />
        <p className="titre text-5xl">Personne n'a encore été élu</p>
        <p className="text-doux">Le vote se fait sur Discord après chaque game.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <Link {...versLaFiche(roi.playerId)} aria-label={`${roi.prenom}, premier, ${roi.dofd} fois ${GROSSE_MERDE}`} className="roi">
        <PortraitJoueur large playerId={roi.playerId} prenom={roi.prenom} className="image" />
        <span className="absolute inset-0 bg-linear-to-t from-black via-black/40 to-transparent" />
        <span aria-hidden className="pluie">
          {Array.from({ length: Math.min(roi.dofd, 12) }, (_, i) => (
            <Crottin key={i} className={cn("chute", i % 3 ? "size-9" : "size-14")} />
          ))}
        </span>
        <span className="relative flex flex-col gap-1 p-6">
          <span className="titre block text-[clamp(64px,8vw,120px)] break-words">{roi.prenom}</span>
          <span className="flex items-center gap-3">
            <Crottin className="size-14" />
            <span className="titre text-5xl text-crottin">
              {roi.dofd} fois {GROSSE_MERDE}
            </span>
          </span>
        </span>
      </Link>
      <ol aria-label="Suite du Hall de la Honte" className="flex flex-col gap-1.5">
        {autres.map((l) => (
          <li key={l.playerId}>
            <Link {...versLaFiche(l.playerId)} className="flex min-h-15 items-center gap-3 rounded-lg bg-plan p-2 pr-4 hover:bg-plan2">
              <span aria-label="Rang" className="titre w-8 text-center text-2xl text-doux">{l.rang}</span>
              <Vignette playerId={l.playerId} prenom={l.prenom} />
              <span className="w-24 truncate font-semibold">{l.prenom}</span>
              <span aria-hidden className="flex min-w-0 flex-1 overflow-hidden">
                {Array.from({ length: Math.min(l.dofd, 12) }, (_, n) => (
                  <Crottin key={n} className="-mr-1.5 size-5 shrink-0 sm:-mr-0.5 sm:size-7" />
                ))}
              </span>
              <span className="titre text-3xl text-crottin">
                {l.dofd}
                <span className="sr-only"> fois {GROSSE_MERDE}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

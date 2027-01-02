import { Link } from "@tanstack/react-router";
import { CrownIcon } from "lucide-react";
import { type Schemas } from "@/api/client";
import { Barre } from "@/components/affrontement";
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
  <span className="relative block size-11 shrink-0 overflow-hidden rounded-md">
    <PortraitJoueur playerId={playerId} prenom={prenom} />
  </span>
);

const HALLS = {
  mvp: { titre: "MVP", vide: "Pas encore de MVP", couleur: "text-or", fond: "bg-or", Icone: ({ className }: { className?: string }) => <CrownIcon aria-hidden className={cn("fill-or text-or", className)} /> },
  honte: { titre: GROSSE_MERDE, vide: "Personne n'a encore été élu", couleur: "text-crottin", fond: "bg-crottin", Icone: Crottin },
} as const;
type Cote = keyof typeof HALLS;

/** Le Hall des MVP face au Hall de la Honte : les deux premiers s'affrontent, puis chaque joueur montre ses titres de chaque côté. */
export function Halls({ mvps, hontes }: { mvps: Schemas["LigneHallDesMvp"][]; hontes: Schemas["LigneHallDeLaHonte"][] }) {
  const fois = { mvp: new Map(mvps.map((l) => [l.playerId, l.mvp])), honte: new Map(hontes.map((l) => [l.playerId, l.dofd])) };
  const joueurs = [...new Map([...mvps, ...hontes].map((l) => [l.playerId, l.prenom]))]
    .map(([playerId, prenom]) => ({ playerId, prenom, mvp: fois.mvp.get(playerId) ?? 0, honte: fois.honte.get(playerId) ?? 0 }))
    .sort((a, b) => b.mvp - b.honte - (a.mvp - a.honte) || b.mvp - a.mvp);
  const max = Math.max(...joueurs.flatMap((j) => [j.mvp, j.honte]));

  return (
    <div className="flex flex-col gap-6">
      <div className="halls flex h-[clamp(260px,42vh,420px)] gap-1.5 overflow-hidden px-6">
        <Premier cote="mvp" joueur={mvps[0]} fois={mvps[0]?.mvp ?? 0} />
        <Premier cote="honte" joueur={hontes[0]} fois={hontes[0]?.dofd ?? 0} />
      </div>
      <p className="text-center text-doux">
        MVP : la meilleure note de l'équipe gagnante. {GROSSE_MERDE} : élue sur Discord après chaque game.
      </p>
      <ol aria-label="MVP et Honte de chaque joueur" className="flex flex-col gap-1">
        {joueurs.map((j) => (
          <li key={j.playerId}>
            <Link {...versLaFiche(j.playerId)} className="grid grid-cols-[1fr_88px_1fr] items-center gap-3 rounded-lg py-1 hover:bg-plan sm:grid-cols-[1fr_170px_1fr]">
              <Titres cote="mvp" fois={j.mvp} max={max} />
              <span className="flex min-w-0 items-center justify-center gap-2.5 sm:justify-start">
                <span className="hidden sm:block"><Vignette playerId={j.playerId} prenom={j.prenom} /></span>
                <span className="truncate font-semibold">{j.prenom}</span>
              </span>
              <Titres cote="honte" fois={j.honte} max={max} />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Le premier d'un Hall, sous une pluie d'une icône par titre. */
function Premier({ cote, joueur, fois }: { cote: Cote; joueur?: { playerId: number; prenom: string }; fois: number }) {
  const { titre, vide, couleur, fond, Icone } = HALLS[cote];
  const honte = cote === "honte";
  if (!joueur) {
    return (
      <div className="lame-podium flex flex-1 items-center justify-center">
        <p className="titre skew-x-[7deg] p-6 text-center text-3xl">{vide}</p>
      </div>
    );
  }
  return (
    <Link {...versLaFiche(joueur.playerId)} aria-label={`${joueur.prenom}, premier, ${fois} fois ${titre}`} className="lame-podium flex-1">
      <PortraitJoueur large playerId={joueur.playerId} prenom={joueur.prenom} className={cn("image", honte && "sepia-75 brightness-80")} />
      <span className="absolute inset-0 bg-linear-to-t from-black via-black/30 to-transparent" />
      <span aria-hidden className="pluie">
        {Array.from({ length: Math.min(fois, 12) }, (_, i) => (
          <Icone key={i} className={cn("chute", i % 3 ? "size-9" : "size-14")} />
        ))}
      </span>
      <span className={cn("absolute inset-x-0 bottom-0 z-1 h-2", fond)} />
      <span className={cn("absolute inset-x-5 bottom-7 z-1 skew-x-[7deg] sm:inset-x-12", honte && "text-right")}>
        <span className={cn("block font-semibold", couleur)}>{titre}, {fois} fois</span>
        <span className="titre block truncate pt-1 text-[clamp(28px,6vw,88px)]">{joueur.prenom}</span>
      </span>
    </Link>
  );
}

function Titres({ cote, fois, max }: { cote: Cote; fois: number; max: number }) {
  const { titre, couleur } = HALLS[cote];
  return (
    <span className={cn("flex items-center gap-2 overflow-hidden px-1", cote === "mvp" && "flex-row-reverse")}>
      <span className={cn("titre w-9 shrink-0 text-center text-2xl", fois ? couleur : "text-doux")}>
        {fois}
        <span className="sr-only"> fois {titre}</span>
      </span>
      <Barre part={fois / max} versLaGauche={cote === "mvp"} className={cn("h-7 min-w-0 flex-1 bg-transparent", couleur)} />
    </span>
  );
}

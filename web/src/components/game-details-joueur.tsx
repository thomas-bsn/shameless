import { useState, type ReactNode } from "react";
import { CrownIcon } from "lucide-react";
import type { Schemas } from "@/api/client";
import { Barre } from "@/components/affrontement";
import type { Participant, Side } from "@/components/game-equipe-table";
import { sidesOf } from "@/components/game-scoreboard";
import { IconePing, type Ping } from "@/components/icones-de-jeu/icone-ping";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { IconeCapacite, IconeSort, type ToucheDeCapacite } from "@/components/icones-de-jeu/icones-catalogue";
import { type IconeDeMesure, ICONES_DE_MESURE as ICONES } from "@/components/icones-de-jeu/icones-de-mesure";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { useChampions } from "@/lib/draft-champions-queries";
import { millierLabel, nombreLabel, posteLabel, roleJoue, statLabel } from "@/lib/game";
import { cn } from "@/lib/utils";

type Recap = Schemas["GameRecapResponse"];
type Details = NonNullable<Participant["details"]>;
type Lecture = (p: Participant) => number | null | undefined;

interface MesureDuJoueur {
  nom: string;
  Icone: IconeDeMesure;
  lire: Lecture;
  decimales?: number;
}

const VISION: MesureDuJoueur[] = [
  { nom: "Balises posées", Icone: ICONES.posees, lire: (p) => p.stats?.wardsPlaced },
  { nom: "Balises détruites", Icone: ICONES.detruites, lire: (p) => p.stats?.wardsKilled },
  { nom: "Balises de contrôle", Icone: ICONES.controle, lire: (p) => p.stats?.controlWardsBought },
];

const PAR_MINUTE: MesureDuJoueur[] = [
  { nom: "Dégâts par minute", Icone: ICONES.degats, lire: (p) => p.details?.degatsParMinute },
  { nom: "Or par minute", Icone: ICONES.or, lire: (p) => p.details?.orParMinute },
  { nom: "CS par minute", Icone: ICONES.cs, lire: (p) => p.details?.csParMinute, decimales: 1 },
  { nom: "Vision par minute", Icone: ICONES.vision, lire: (p) => p.details?.visionParMinute, decimales: 1 },
];

/** Une mesure du joueur et sa barre, pleine quand il a la meilleure valeur de la game. */
function Mesure({ mesure: { nom, Icone, lire, decimales = 0 }, joueur, joueurs, side }: { mesure: MesureDuJoueur; joueur: Participant; joueurs: Participant[]; side: Side }) {
  const valeur = lire(joueur) ?? null;
  const max = Math.max(0, ...joueurs.map((p) => lire(p) ?? 0));
  const meilleur = valeur != null && valeur > 0 && valeur === max;
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
      <Icone aria-hidden className="size-5 text-doux" />
      <dl className="flex items-baseline justify-between gap-2">
        <dt className="text-sm text-zinc-300">{nom}</dt>
        <dd className="titre flex items-center gap-1.5 text-3xl">
          {meilleur && <CrownIcon role="img" aria-label="Meilleur de la game" className="size-4.5 fill-or text-or" />}
          {nombreLabel(valeur, decimales)}
        </dd>
      </dl>
      <Barre part={valeur == null || max === 0 ? 0 : valeur / max} className={cn("col-start-2", side === "red" ? "text-rouge" : "text-bleu")} />
    </div>
  );
}

/** Un groupe de mesures : son titre et ses lignes, qui arrivent l'une après l'autre. */
function Groupe({ titre, children, className }: { titre: string; children: ReactNode; className?: string }) {
  return (
    <section role="group" aria-label={titre} className={cn("flex min-w-0 flex-col gap-4", className)}>
      <h3 className="titre text-2xl text-doux">{titre}</h3>
      {children}
    </section>
  );
}

const CAPACITES: [ToucheDeCapacite, keyof NonNullable<Details["sortsLances"]>][] = [
  ["Q", "q"],
  ["W", "w"],
  ["E", "e"],
  ["R", "r"],
];

const PINGS: Ping[] = [
  "allIn",
  "assistMe",
  "basic",
  "command",
  "danger",
  "enemyMissing",
  "enemyVision",
  "getBack",
  "hold",
  "needVision",
  "onMyWay",
  "push",
  "retreat",
  "visionCleared",
];

/** Un sort lancé : son icône, sa touche en pastille et le nombre de lancers. */
function SortLance({ touche, nombre, icone }: { touche: string; nombre: number | null | undefined; icone: ReactNode }) {
  return (
    <div className="flex w-14 flex-col items-center gap-1 text-center">
      <span className="relative">
        {icone}
        <span className="absolute -bottom-2 left-1/2 flex h-4 min-w-4 -translate-x-1/2 items-center justify-center rounded-full bg-fond px-1 text-[10px] leading-none">
          {touche}
        </span>
      </span>
      <span className="mt-2 font-mono text-lg font-semibold tabular-nums">{statLabel(nombre ?? null)}</span>
    </div>
  );
}

/** Les dégâts d'un joueur en une barre partagée entre physiques, magiques et bruts. */
function DegatsParType({ joueur }: { joueur: Participant }) {
  const s = joueur.stats;
  const types = [
    { nom: "Dégâts physiques", Icone: ICONES.physiques, valeur: s?.physicalDamageToChampions ?? null, fond: "fill-white", texte: "text-white" },
    { nom: "Dégâts magiques", Icone: ICONES.magiques, valeur: s?.magicDamageToChampions ?? null, fond: "fill-doux", texte: "text-doux" },
    { nom: "Dégâts bruts", Icone: ICONES.bruts, valeur: s?.trueDamageToChampions ?? null, fond: "fill-zinc-600", texte: "text-zinc-600" },
  ];
  const total = types.reduce((n, t) => n + (t.valeur ?? 0), 0);
  const parts = types.map((t) => (total === 0 ? 0 : ((t.valeur ?? 0) / total) * 100));
  return (
    <>
      <svg aria-hidden className="block h-4 w-full -skew-x-[20deg] bg-white/10">
        <g className="remplit">
          {types.map((t, i) => (
            <rect key={t.nom} x={`${parts.slice(0, i).reduce((a, b) => a + b, 0)}%`} width={`${parts[i]}%`} height="100%" className={cn("stroke-fond stroke-1 transition-[x,width] duration-500 ease-sec", t.fond)} />
          ))}
        </g>
      </svg>
      <dl className="flex flex-col gap-3">
        {types.map(({ nom, Icone, valeur, texte }) => (
          <div key={nom} className="flex items-baseline gap-3">
            <Icone aria-hidden className={cn("size-5 translate-y-1 fill-current", texte)} />
            <dt className="flex-1 text-sm text-zinc-300">{nom}</dt>
            <dd className="titre text-3xl">{millierLabel(valeur)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/**
 * Le détail d'un joueur de la game : stats par minute, vision, dégâts par type, sorts lancés et pings
 * (ces deux derniers seulement si le Rapport les porte ; les pings à zéro ne sont pas affichés).
 */
function DetailsDuJoueur({ participant, side, joueurs }: { participant: Participant; side: Side; joueurs: Participant[] }) {
  const champion = useChampions().data?.find((c) => c.id === participant.championId);
  const d = participant.details;
  const role = roleJoue(participant);
  const sorts = d?.sortsLances;
  const pings = d?.pings ? PINGS.filter((cle) => (d.pings?.[cle] ?? 0) > 0) : [];
  const ligne = (m: MesureDuJoueur) => <Mesure key={m.nom} mesure={m} joueur={participant} joueurs={joueurs} side={side} />;

  return (
    <div role="group" aria-label={`Détails de ${participant.prenom}`} className="@container flex flex-col gap-7">
      <div className="scene relative flex h-44 items-end overflow-hidden rounded-lg bg-black sm:h-56">
        <div key={participant.playerId} aria-hidden className="croise absolute inset-0">
          <PortraitJoueur large playerId={participant.playerId} prenom={participant.prenom} champion={participant.championId} className="zoom-lent object-[50%_22%]" />
          <span className="absolute inset-0 bg-linear-to-r from-black via-black/50 to-transparent" />
        </div>
        <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-1.5", side === "red" ? "bg-rouge" : "bg-bleu")} />
        <div key={`nom${participant.playerId}`} className="surgit relative p-5 pb-7">
          <p className="titre text-6xl sm:text-7xl">{participant.prenom}</p>
          <p className="mt-1 flex items-center gap-2 text-zinc-200">
            {role && <IconeRole role={role} decoratif className="size-5" />}
            {[champion?.name ?? participant.championId, posteLabel(d?.role ?? participant.stats?.position)].filter(Boolean).join(" · ") || "Champion inconnu"}
            {participant.stats?.champLevel != null && <span className="text-doux">niveau {participant.stats.champLevel}</span>}
          </p>
        </div>
      </div>
      <div className="grid gap-x-10 gap-y-8 @min-[36rem]:grid-cols-2 @min-[48rem]:grid-cols-3">
        <Groupe titre="Par minute">
          <div className="cascade flex flex-col gap-4">{PAR_MINUTE.map(ligne)}</div>
        </Groupe>
        <Groupe titre="Vision">
          <div className="cascade flex flex-col gap-4">{VISION.map(ligne)}</div>
        </Groupe>
        <Groupe titre="Dégâts par type">
          <DegatsParType joueur={participant} />
        </Groupe>
        {sorts && (
          <Groupe titre="Sorts lancés" className="@min-[48rem]:col-span-2">
            <div className="flex flex-wrap gap-x-4 gap-y-3">
              {CAPACITES.map(([touche, cle]) => (
                <SortLance
                  key={cle}
                  touche={touche}
                  nombre={sorts[cle]}
                  icone={<IconeCapacite championId={participant.championId} touche={touche} className="size-12" />}
                />
              ))}
              <SortLance touche="D" nombre={sorts.d} icone={<IconeSort sortId={d?.spell1Id} className="size-12" />} />
              <SortLance touche="F" nombre={sorts.f} icone={<IconeSort sortId={d?.spell2Id} className="size-12" />} />
            </div>
          </Groupe>
        )}
        {pings.length > 0 && (
          <Groupe titre="Pings">
            <div className="flex flex-wrap gap-x-4 gap-y-3">
              {pings.map((cle) => (
                <span key={cle} className="flex flex-col items-center gap-1">
                  <IconePing ping={cle} className="size-7" />
                  <span className="titre text-xl">{statLabel(d?.pings?.[cle] ?? null)}</span>
                </span>
              ))}
            </div>
          </Groupe>
        )}
      </div>
    </div>
  );
}

/** Les joueurs de la game en lames, puis le détail de celui qui est choisi. */
export function SelecteurDeJoueur({ game }: { game: Recap }) {
  const joueurs = sidesOf(game).flatMap((c) => c.players.map((p) => ({ p, side: c.side })));
  const [choisi, setChoisi] = useState<number | null>(null);
  const courant = joueurs.find((j) => j.p.playerId === choisi) ?? joueurs[0];
  if (!courant) return null;

  return (
    <div className="@container flex flex-col gap-3">
      <div role="group" aria-label="Joueur" className="grid grid-cols-5 gap-1 px-1.5 @min-[40rem]:grid-cols-10">
        {joueurs.map(({ p, side }) => {
          const actuel = p.playerId === courant.p.playerId;
          return (
            <button
              key={p.playerId}
              type="button"
              aria-pressed={actuel}
              onClick={() => setChoisi(p.playerId)}
              className="scene group relative h-20 -skew-x-[7deg] overflow-hidden bg-plan2 text-white"
            >
              <span aria-hidden className={cn("absolute inset-y-0 -inset-x-3 skew-x-[7deg] transition duration-300", !actuel && "brightness-60 grayscale-50 group-hover:brightness-90 group-hover:grayscale-0")}>
                <PortraitJoueur playerId={p.playerId} prenom={p.prenom} champion={p.championId} className="object-[50%_12%]" />
              </span>
              <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/85 to-transparent to-65%" />
              <span aria-hidden className={cn("absolute inset-x-0 bottom-0 transition-[height]", actuel ? "h-2" : "h-1", side === "red" ? "bg-rouge" : "bg-bleu")} />
              <span className="titre absolute inset-x-1 bottom-3 skew-x-[7deg] truncate text-center text-lg leading-none">{p.prenom}</span>
            </button>
          );
        })}
      </div>
      <DetailsDuJoueur participant={courant.p} side={courant.side} joueurs={joueurs.map((j) => j.p)} />
    </div>
  );
}

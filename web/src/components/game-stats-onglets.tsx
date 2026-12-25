import { CrownIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Schemas } from "@/api/client";
import { Affrontement, Barre } from "@/components/affrontement";
import { type Participant, type Side, TableauEquipe } from "@/components/game-equipe-table";
import { SelecteurDeJoueur } from "@/components/game-details-joueur";
import { sidesOf } from "@/components/game-scoreboard";
import { type IconeDeMesure, ICONES_DE_MESURE as ICONES } from "@/components/icones-de-jeu/icones-de-mesure";
import {
  millierLabel,
  nombreLabel,
  parMinute,
  partLabel,
  sommeConnue,
  statLabel,
} from "@/lib/game";
import { cn } from "@/lib/utils";

type Recap = Schemas["GameRecapResponse"];
type Stats = Schemas["StatsDuParticipant"];

/** Un indicateur lu sur les stats d'un joueur ; absent (null) quand le Companion ne l'a pas envoyé. */
type Mesure = (s: Stats) => number | null | undefined;

interface Contexte {
  durationSeconds: number | null;
  /** Le total de l'équipe du joueur, pour la part de l'équipe. */
  totalEquipe: (mesure: Mesure) => number | null;
  /** Le plus grand total de la Game pour une mesure, pour proportionner les barres. */
  maxBarre: (mesure: Mesure) => number;
  side: Side;
}

interface Colonne {
  titre: string;
  Icone: IconeDeMesure;
  cell: (p: Participant, ctx: Contexte) => ReactNode;
}

interface Total {
  nom: string;
  Icone: IconeDeMesure;
  mesure: Mesure;
  /** Vrai quand en avoir plus n'est pas gagner (les dégâts subis). */
  neutre?: boolean;
  /** Si défini, on montre la valeur par minute (avec ces décimales) plutôt que le total. */
  parMinute?: number;
  format?: (total: number | null) => string;
}

interface Onglet {
  totaux: Total[];
  colonnes: Colonne[];
  /** Le résumé d'une équipe, à droite de son titre. */
  meta: (total: (m: Mesure) => number | null) => string;
}

const valeur = (p: Participant, mesure: Mesure): number | null => (p.stats ? (mesure(p.stats) ?? null) : null);

const dommages: Mesure = (s) => s.damageToChampions;
const subis: Mesure = (s) => s.damageTaken;
const or: Mesure = (s) => s.goldEarned;
const tours: Mesure = (s) => s.turretKills;
const dragons: Mesure = (s) => s.dragonKills;
const barons: Mesure = (s) => s.baronKills;
const objectifs: Mesure = (s) => s.damageToObjectives;
const vision: Mesure = (s) => s.visionScore;
const posees: Mesure = (s) => s.wardsPlaced;
const detruites: Mesure = (s) => s.wardsKilled;
const controle: Mesure = (s) => s.controlWardsBought;

/** Une valeur, avec la couronne quand personne n'a fait mieux dans la game (un zéro ne se couronne pas). */
function Valeur({ texte, meilleure }: { texte: ReactNode; meilleure: boolean }) {
  return (
    <span className={cn("titre flex items-center gap-1 text-xl whitespace-nowrap sm:text-2xl", meilleure ? "text-white" : "text-zinc-300")}>
      {texte}
      {meilleure && <CrownIcon role="img" aria-label="Meilleur de la game" className="size-3.5 shrink-0 fill-or text-or sm:size-4" />}
    </span>
  );
}

/** Une valeur et, sur demande, une barre proportionnelle au plus gros total de la Game ; pas de barre sans valeur. */
const colonne = (titre: string, Icone: IconeDeMesure, mesure: Mesure, { format = statLabel, barre = false, neutre = false } = {}): Colonne => ({
  titre,
  Icone,
  cell: (p, ctx) => {
    const v = valeur(p, mesure);
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <Valeur texte={format(v)} meilleure={!neutre && v != null && v > 0 && v === ctx.maxBarre(mesure)} />
        {barre && v != null && (
          <Barre part={v / ctx.maxBarre(mesure)} className={neutre ? "text-white/40" : ctx.side === "red" ? "text-rouge" : "text-bleu"} />
        )}
      </div>
    );
  },
});

const parMinuteColonne = (mesure: Mesure, decimales: number): Colonne => ({
  titre: "Par minute",
  Icone: ICONES.parMinute,
  cell: (p, ctx) => {
    const v = parMinute(valeur(p, mesure), ctx.durationSeconds);
    return (
      <span className="titre text-xl whitespace-nowrap text-zinc-300 sm:text-2xl">
        {nombreLabel(v, decimales)}
        {v != null && <span className="hidden font-sans text-xs font-normal text-doux sm:inline"> /min</span>}
      </span>
    );
  },
});

const total = (n: number | null) => nombreLabel(n);

const ONGLETS = {
  degats: {
    totaux: [
      { nom: "Dégâts infligés", Icone: ICONES.degats, mesure: dommages, format: millierLabel },
      { nom: "Dégâts par minute", Icone: ICONES.parMinute, mesure: dommages, parMinute: 0 },
      { nom: "Dégâts subis", Icone: ICONES.subis, neutre: true, mesure: subis, format: millierLabel },
      { nom: "Or gagné", Icone: ICONES.or, mesure: or, format: millierLabel },
    ],
    colonnes: [
      colonne("Dégâts infligés", ICONES.degats, dommages, { format: millierLabel, barre: true }),
      parMinuteColonne(dommages, 0),
      {
        titre: "Part de l'équipe",
        Icone: ICONES.part,
        cell: (p, ctx) => (
          <span className="titre text-xl text-zinc-300 sm:text-2xl">{partLabel(valeur(p, dommages), ctx.totalEquipe(dommages))}</span>
        ),
      },
      colonne("Dégâts subis", ICONES.subis, subis, { format: millierLabel, barre: true, neutre: true }),
    ],
    meta: (t) => `${millierLabel(t(dommages))} infligés`,
  },
  objectifs: {
    totaux: [
      { nom: "Tours", Icone: ICONES.tours, mesure: tours, format: total },
      { nom: "Dragons", Icone: ICONES.dragons, mesure: dragons, format: total },
      { nom: "Barons", Icone: ICONES.barons, mesure: barons, format: total },
    ],
    colonnes: [
      colonne("Tours", ICONES.tours, tours),
      colonne("Dragons", ICONES.dragons, dragons),
      colonne("Barons", ICONES.barons, barons),
      colonne("Dégâts aux objectifs", ICONES.objectifs, objectifs, { format: millierLabel, barre: true }),
    ],
    meta: (t) => `${statLabel(t(tours))} tours · ${statLabel(t(dragons))} dragons · ${statLabel(t(barons))} barons`,
  },
  vision: {
    totaux: [
      { nom: "Score de vision", Icone: ICONES.vision, mesure: vision, format: total },
      { nom: "Balises posées", Icone: ICONES.posees, mesure: posees, format: total },
      { nom: "Balises détruites", Icone: ICONES.detruites, mesure: detruites, format: total },
      { nom: "Balises de contrôle", Icone: ICONES.controle, mesure: controle, format: total },
    ],
    colonnes: [
      colonne("Score de vision", ICONES.vision, vision, { barre: true }),
      parMinuteColonne(vision, 1),
      colonne("Posées", ICONES.posees, posees),
      colonne("Détruites", ICONES.detruites, detruites),
      colonne("Contrôle", ICONES.controle, controle),
    ],
    meta: (t) => `${statLabel(t(vision))} de score`,
  },
} satisfies Record<string, Onglet>;

type NomOnglet = keyof typeof ONGLETS;

/** Une comparaison : les totaux des deux équipes l'un contre l'autre, puis le tableau de chaque équipe. */
function Comparaison({ game, onglet }: { game: Recap; onglet: NomOnglet }) {
  const { totaux, colonnes, meta }: Onglet = ONGLETS[onglet];
  const cotes = sidesOf(game);
  const durationSeconds = game.match?.durationSeconds ?? null;
  const sommeDe = (players: Participant[], mesure: Mesure) => sommeConnue(players.map((p) => valeur(p, mesure)));
  const maxBarre = (mesure: Mesure) => Math.max(1, ...cotes.flatMap((c) => c.players.map((p) => valeur(p, mesure) ?? 0)));

  const camp = (c: (typeof cotes)[number], t: Total) => {
    const somme = sommeDe(c.players, t.mesure);
    const manquants = somme == null ? 0 : c.players.filter((p) => valeur(p, t.mesure) == null).length;
    const affichee = t.parMinute != null ? parMinute(somme, durationSeconds) : somme;
    const texte = t.parMinute != null ? nombreLabel(affichee, t.parMinute) : (t.format ?? total)(affichee);
    return {
      side: c.side,
      valeur: affichee,
      partiel: manquants > 0,
      texte: manquants > 0 ? <span title={`Total partiel : ${manquants} joueur${manquants > 1 ? "s" : ""} sans cette stat`}>≥ {texte}</span> : texte,
    };
  };

  return (
    <div className="flex flex-col gap-9">
      <div className="cascade grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {totaux.map((t) => {
          const [gauche, droite] = [camp(cotes[0]!, t), camp(cotes[1]!, t)];
          return (
            <Affrontement key={t.nom} nom={t.nom} Icone={t.Icone} gauche={gauche} droite={droite} neutre={t.neutre || gauche.partiel || droite.partiel} />
          );
        })}
      </div>
      {cotes.map((c) => {
        const ctx: Contexte = { durationSeconds, totalEquipe: (m) => sommeDe(c.players, m), maxBarre, side: c.side };
        return (
          <TableauEquipe
            key={c.side}
            team={c.team}
            side={c.side}
            players={c.players}
            resume={meta((m) => sommeDe(c.players, m))}
            colonnes={colonnes}
            ligne={(p) => colonnes.map((col) => col.cell(p, ctx))}
          />
        );
      })}
    </div>
  );
}

const COMPARAISONS: Array<[NomOnglet, string, IconeDeMesure]> = [
  ["degats", "Dégâts", ICONES.degats],
  ["objectifs", "Objectifs", ICONES.objectifs],
  ["vision", "Vision", ICONES.vision],
];

/** L'onglet Détails : le joueur choisi, puis la comparaison des équipes (dégâts, objectifs, vision). */
export function OngletDetails({ game }: { game: Recap }) {
  const [comparaison, setComparaison] = useState<NomOnglet>("degats");
  return (
    <div className="flex flex-col gap-12">
      <SelecteurDeJoueur game={game} />
      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="titre text-4xl">Comparer les équipes</h2>
          <div className="flex gap-1">
            {COMPARAISONS.map(([nom, titre, Icone]) => (
              <button key={nom} type="button" aria-pressed={comparaison === nom} onClick={() => setComparaison(nom)} className="seg flex items-center gap-2">
                <Icone aria-hidden className="size-4.5" />
                {titre}
              </button>
            ))}
          </div>
        </div>
        <Comparaison key={comparaison} game={game} onglet={comparaison} />
      </section>
    </div>
  );
}

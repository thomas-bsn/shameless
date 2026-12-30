import type { Schemas } from "@/api/client";
import { nomDeLaPrise, nomDuDetail } from "@/lib/objectifs";

export type Cote = "blue" | "red";

/** La réponse de GET /games/{id}/replay : temps en ms, coordonnées du jeu (origine en bas à gauche), listes triées par t. */
export type Replay = Schemas["ReplayDeGameResponse"];
/** `joueur` est un numéro propre au replay (1 à 10), pas un id de base. */
export type JoueurDeReplay = Schemas["JoueurDuReplay"];
/** `side` est l'équipe qui réussit l'action. */
export type EvenementDeReplay = Schemas["EvenementDuReplay"];

export const coteDe = (side: string | null | undefined): Cote | null => (side === "blue" || side === "red" ? side : null);

export interface Lieu {
  x: number;
  y: number;
}
export interface Point extends Lieu {
  t: number;
}

/** Un bout de trajet sans coupure : le joueur y glisse d'un point à l'autre, ou y reste mort. */
export interface Troncon {
  de: number;
  points: Point[];
  /** L'heure de réapparition estimée, si le joueur est mort. */
  retourA: number | null;
}

export interface Place extends Lieu {
  mort: boolean;
  retourA: number | null;
}

export const FONTAINES: Record<Cote, Lieu> = { blue: { x: 400, y: 400 }, red: { x: 14300, y: 14400 } };
/** Le rayon qui couvre toute une base, depuis sa fontaine. */
const RAYON_DE_BASE = 4700;
/** Plus près que ça, on rentre dans sa base à pied. */
const RETOUR_A_PIED = 3000;
/** Un champion avec ses bottes, en unités par ms. */
const VITESSE = 0.45;
/** Au-delà, aucune course n'explique le trajet : bien plus vite qu'un champion lancé, avec une large marge. */
const COURSE = 0.65;
const MARGE_DE_COURSE = 1200;
/** La portée d'une attaque et l'imprécision d'un relevé : plus loin, ce n'est plus le même endroit. */
const MARGE = 800;
/** Un relevé aussi près du corps est celui du corps. */
const SUR_LE_CORPS = 50;
/** Aucune mort ne dure plus longtemps. */
const MORT_LA_PLUS_LONGUE = 80_000;

export const distance = (a: Lieu, b: Lieu) => Math.hypot(a.x - b.x, a.y - b.y);
export const aPied = (a: Point, b: Point) => distance(a, b) <= MARGE_DE_COURSE + COURSE * Math.abs(b.t - a.t);

/** L'attente avant de réapparaître, en secondes, du niveau 1 au niveau 18. */
const ATTENTES = [10, 10, 12, 12, 14, 16, 20, 25, 28, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50, 52.5];

/** Ce que le temps de jeu ajoute à l'attente : rien avant 15 minutes, puis de plus en plus, jusqu'à la moitié. */
function rallonge(t: number): number {
  const min = t / 60_000;
  if (min < 15) return 0;
  if (min < 30) return Math.ceil(2 * (min - 15)) * 0.00425;
  if (min < 45) return 0.1275 + Math.ceil(2 * (min - 30)) * 0.003;
  return Math.min(0.5, 0.2175 + Math.ceil(2 * (min - 45)) * 0.0145);
}

/** L'attente avant de réapparaître. Sans niveau connu, elle suit seulement le temps de jeu. */
const attenteDeRetour = (t: number, niveau: number | null) =>
  niveau === null
    ? Math.min(75_000, 10_000 + 1400 * (t / 60_000))
    : ATTENTES[Math.max(1, Math.min(ATTENTES.length, niveau)) - 1]! * 1000 * (1 + rallonge(t));

/** Le trajet d'un joueur, coupé aux morts, aux retours base et aux téléportations. Vide si on ne sait rien de lui. */
export function pisteDe(replay: Replay, joueur: number): Troncon[] {
  const cote = coteDe(replay.joueurs.find((j) => j.joueur === joueur)?.side);
  if (!cote) return [];
  const fontaine = FONTAINES[cote];
  const releves = replay.positions.filter((p) => p.joueur === joueur);
  const morts = replay.evenements.filter((e) => e.type === "kill" && e.victime === joueur);

  // Le lieu d'une action est celui de la cible : un sort à longue portée ne déplace pas son auteur. Une action hors
  // d'atteinte à pied ne compte donc que si un relevé ou sa propre mort montre le joueur tout près, au même moment.
  const surs = [...releves, ...morts.flatMap(({ t, x, y }) => (x == null || y == null ? [] : [{ t, x, y }]))].sort((a, b) => a.t - b.t);
  const actions = replay.evenements.flatMap(({ t, x, y, type, tueur, assistants }): Point[] => {
    const present = tueur === joueur || (type === "kill" && assistants.includes(joueur));
    if (!present || x == null || y == null) return [];
    const ici = { t, x, y };
    const voisins = [surs.findLast((r) => r.t <= t), surs.find((r) => r.t > t)].filter((r) => r !== undefined);
    const prouve = voisins.some((r) => Math.abs(r.t - t) < 15_000 && distance(r, ici) < 2500);
    return prouve || voisins.every((r) => aPied(r, ici)) ? [ici] : [];
  });
  const etapes = [
    ...releves.map((point) => ({ t: point.t, point, meurt: false, releve: true })),
    ...actions.map((point) => ({ t: point.t, point, meurt: false, releve: false })),
    ...morts.map(({ t, x, y }) => ({ t, point: x == null || y == null ? null : { t, x, y }, meurt: true, releve: false })),
  ].sort((a, b) => a.t - b.t || Number(a.meurt) - Number(b.meurt));

  let courant: Troncon = { de: 0, points: [], retourA: null };
  const troncons = [courant];
  const ouvrir = (de: number, points: Point[], retourA: number | null = null) => {
    courant = { de, points, retourA };
    troncons.push(courant);
  };
  const aller = ({ t, x, y }: Point) => {
    const point = { t, x, y };
    const avant = courant.points.at(-1);
    if (!avant) return void courant.points.push(point);
    const rentre =
      distance(point, fontaine) < RAYON_DE_BASE && distance(avant, fontaine) >= RAYON_DE_BASE && distance(avant, point) > RETOUR_A_PIED;
    if (!rentre && aPied(avant, point)) {
      if (avant.t === t) courant.points.pop();
      courant.points.push(point);
      return;
    }
    const coupure = (avant.t + t) / 2;
    ouvrir(coupure, rentre && coupure < t ? [{ t: coupure, ...fontaine }, point] : [point]);
  };

  let reveil = 0;
  for (const { t, point, meurt } of etapes) {
    // Pendant une mort, un relevé montre le corps.
    if (t < reveil) continue;
    if (point) aller(point);
    if (!meurt) continue;
    const corps = courant.points.at(-1);
    if (!corps) continue;
    const niveau = replay.mesures.findLast((m) => m.joueur === joueur && m.t <= t)?.niveau ?? null;
    // Un relevé encore sur le corps prouve que l'attente n'est pas finie.
    const surLeCorps = releves.findLast((p) => p.t > t && p.t < t + MORT_LA_PLUS_LONGUE && distance(p, corps) < SUR_LE_CORPS);
    const auPlusTot = surLeCorps ? surLeCorps.t + 1 : t + 1000;
    const prevu = Math.max(auPlusTot, t + attenteDeRetour(t, niveau));
    // Un relevé loin du corps, ou une autre mort, prouve que le joueur est revenu plus tôt que prévu. Pas un kill ni une
    // assistance : un poison ou un sort lancé avant de mourir en donne encore.
    const preuve = etapes.find((e) => e.t > t && (e.meurt || e.t >= prevu || (e.releve && distance(e.point!, corps) > MARGE)));
    if (preuve) reveil = Math.min(prevu, preuve.t, Math.max(auPlusTot, preuve.t - distance(fontaine, preuve.point ?? fontaine) / VITESSE));
    else reveil = prevu;
    ouvrir(t, [{ t, x: corps.x, y: corps.y }], reveil);
    ouvrir(reveil, [{ t: reveil, ...fontaine }]);
  }
  return troncons.filter((troncon) => troncon.points.length > 0);
}

/** La pente en un point (Fritsch-Carlson) : la courbe reste douce et ne dépasse jamais ses points. */
function pente(points: Point[], i: number, axe: "x" | "y"): number {
  const secante = (a?: Point, b?: Point) => (a && b ? (b[axe] - a[axe]) / (b.t - a.t) : null);
  const avant = secante(points[i - 1], points[i]);
  const apres = secante(points[i], points[i + 1]);
  if (avant === null || apres === null) return avant ?? apres ?? 0;
  return avant * apres <= 0 ? 0 : (2 * avant * apres) / (avant + apres);
}

/** Où est le joueur à l'instant t ; null si on ne sait rien de lui. */
export function placeA(piste: Troncon[], t: number): Place | null {
  const troncon = piste.findLast((x) => x.de <= t) ?? piste[0];
  if (!troncon) return null;
  const { points, retourA } = troncon;
  const etat = { mort: retourA !== null, retourA };
  const i = points.findLastIndex((p) => p.t <= t);
  const a = points[Math.max(i, 0)]!;
  const b = points[i + 1];
  if (i < 0 || !b) return { x: a.x, y: a.y, ...etat };
  const h = b.t - a.t;
  const s = (t - a.t) / h;
  const glisse = (axe: "x" | "y") =>
    (1 + 2 * s) * (1 - s) ** 2 * a[axe] +
    s * (1 - s) ** 2 * h * pente(points, i, axe) +
    s * s * (3 - 2 * s) * b[axe] +
    s * s * (s - 1) * h * pente(points, i + 1, axe);
  return { x: glisse("x"), y: glisse("y"), ...etat };
}

/** Le côté de la carte affichée. */
export const COTE_CARTE = 512;

/** Un lieu du jeu sur l'image de la carte : l'axe Y du jeu monte, celui de l'écran descend. */
export const surLaCarte = (x: number, y: number): [number, number] => [
  ((x + 120) / 14_990) * COTE_CARTE,
  COTE_CARTE - ((y + 120) / 15_100) * COTE_CARTE,
];

/** Ce qu'un joueur a fait jusqu'à l'instant t. L'or et les CS sont ceux du dernier relevé, null s'il n'y en a pas. */
export function bilanA(replay: Replay, joueur: number, t: number) {
  const kills = replay.evenements.filter((e) => e.type === "kill" && e.t <= t);
  const mesure = replay.mesures.findLast((m) => m.joueur === joueur && m.t <= t);
  return {
    kills: kills.filter((e) => e.tueur === joueur).length,
    morts: kills.filter((e) => e.victime === joueur).length,
    assists: kills.filter((e) => e.assistants.includes(joueur)).length,
    or: mesure?.or ?? null,
    cs: mesure?.cs ?? null,
  };
}

export const killsDuCote = (evenements: EvenementDeReplay[], side: Cote, t = Infinity) =>
  evenements.filter((e) => e.type === "kill" && e.side === side && e.t <= t).length;

export interface Moment {
  de: number;
  a: number;
  titre: string;
  /** Le côté qui en sort gagnant ; null à égalité. */
  side: Cote | null;
  kills: Record<Cote, number>;
  /** Le milieu de l'action ; null si aucun événement n'a de lieu. */
  centre: Lieu | null;
  evenements: EvenementDeReplay[];
}

/** Au-delà, deux événements n'appartiennent plus à la même action. */
const PAUSE_MAX = 15_000;
const ECART_MAX = 5000;
const KILLS_D_UN_COMBAT = 3;

/** Les événements proches dans le temps et sur la carte forment une même action. */
export function groupesDe(evenements: EvenementDeReplay[]): EvenementDeReplay[][] {
  const groupes: EvenementDeReplay[][] = [];
  for (const e of evenements) {
    const groupe = groupes.findLast((g) => {
      const dernier = g.at(-1)!;
      const proche = [e.x, e.y, dernier.x, dernier.y].includes(null) || distance(e as Lieu, dernier as Lieu) <= ECART_MAX;
      return e.t - dernier.t <= PAUSE_MAX && proche;
    });
    if (groupe) groupe.push(e);
    else groupes.push([e]);
  }
  return groupes;
}

/** Les combats (trois kills ou plus), les objectifs, les inhibiteurs et le premier sang. */
export function moments({ evenements }: Pick<Replay, "evenements">): Moment[] {
  const premierSang = evenements.find((e) => e.type === "kill");

  return groupesDe(evenements).flatMap((groupe) => {
    const combat = groupe.filter((e) => e.type === "kill").length >= KILLS_D_UN_COMBAT;
    const objectif = groupe.find((e) => e.type === "objectif") ?? groupe.find((e) => e.detail === "inhibiteur");
    const nom = objectif && nomDuDetail(objectif.detail);
    const titre = combat ? (nom ? `Combat et ${nom.toLowerCase()}` : "Combat") : nom ?? (groupe.includes(premierSang!) ? "Premier sang" : null);
    if (!titre) return [];
    return momentDe(groupe, titre, combat, objectif);
  });
}

/** Résume un groupe d'événements : quand, où, et qui en sort gagnant. */
export function momentDe(groupe: EvenementDeReplay[], titre: string, combat: boolean, objectif?: EvenementDeReplay): Moment {
  const kills = { blue: killsDuCote(groupe, "blue"), red: killsDuCote(groupe, "red") };
  const devant = kills.blue === kills.red ? null : kills.blue > kills.red ? "blue" : "red";
  const lieux = groupe.filter((e): e is EvenementDeReplay & Lieu => e.x !== null && e.y !== null);
  const milieu = (axe: "x" | "y") => lieux.reduce((somme, l) => somme + l[axe], 0) / lieux.length;
  return {
    de: groupe[0]!.t,
    a: groupe.at(-1)!.t,
    titre,
    side: objectif && !combat ? coteDe(objectif.side) : devant,
    kills,
    centre: lieux.length > 0 ? { x: milieu("x"), y: milieu("y") } : null,
    evenements: groupe,
  };
}

/** Pousse les pions qui se recouvrent, pour que dix champions au même endroit restent lisibles. */
export function ecarter(pions: [number, number][], ecart: number): [number, number][] {
  const places = pions.map(([x, y]): [number, number] => [x, y]);
  for (let tour = 0; tour < 12; tour++) {
    for (let i = 0; i < places.length; i++) {
      for (let j = 0; j < i; j++) {
        const [a, b] = [places[i]!, places[j]!];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d >= ecart) continue;
        // Au même point exactement, chaque paire part dans sa propre direction.
        const angle = d > 0.01 ? Math.atan2(a[1] - b[1], a[0] - b[0]) : i * 2.4 + j;
        const pousse = (ecart - d) / 2;
        a[0] += Math.cos(angle) * pousse;
        a[1] += Math.sin(angle) * pousse;
        b[0] -= Math.cos(angle) * pousse;
        b[1] -= Math.sin(angle) * pousse;
      }
    }
  }
  return places;
}

/** Un événement en une phrase : « Alix tue Farah », « Dragon pour les bleus ». */
export function phraseDe({ type, detail, element, side, tueur, victime }: EvenementDeReplay, joueurs: JoueurDeReplay[]): string {
  const nom = (numero: number | null) => joueurs.find((j) => j.joueur === numero)?.prenom;
  if (type === "kill") return nom(tueur) ? `${nom(tueur)} tue ${nom(victime) ?? "un adversaire"}` : `${nom(victime) ?? "Un joueur"} meurt`;
  const camp = side && (side === "blue" ? " pour les bleus" : " pour les rouges");
  return nomDeLaPrise({ detail, element }) + (camp ?? "");
}

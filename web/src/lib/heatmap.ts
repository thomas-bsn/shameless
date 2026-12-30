import { type Cote, coteDe, distance, type EvenementDeReplay, FONTAINES, type Lieu, pisteDe, placeA, type Replay, surLaCarte } from "@/lib/replay";

/** La présence se lit dans les relevés de position : un par joueur et par minute. */
export type Quoi = "morts" | "kills" | "presence";
export type Periode = "tout" | "debut" | "milieu" | "fin";

const MIN = 60_000;
/** Chaque période va de `de` (compris) à `a` (non compris). */
export const PERIODES: Record<Periode, { nom: string; de: number; a: number }> = {
  tout: { nom: "Tout", de: 0, a: Infinity },
  debut: { nom: "0-14 min", de: 0, a: 14 * MIN },
  milieu: { nom: "14-25 min", de: 14 * MIN, a: 25 * MIN },
  fin: { nom: "25+ min", de: 25 * MIN, a: Infinity },
};

export interface Filtres {
  quoi: Quoi;
  /** Le camp de ceux qui meurent, de ceux qui tuent ou de ceux qui sont là, selon `quoi`. */
  cote: Cote | "tous";
  /** Le numéro du joueur dans le replay. */
  joueur: number | null;
  periode: Periode;
}

export interface PointDeChaleur {
  /** Sur l'image de la carte. */
  x: number;
  y: number;
  zone: string;
  /** Le camp de la victime, ou du joueur présent. */
  camp: Cote | null;
  /** Le kill à cet endroit ; null pour un relevé de position. */
  kill: EvenementDeReplay | null;
}

const DRAGON: Lieu = { x: 9866, y: 4414 };
const BARON: Lieu = { x: 5007, y: 10471 };
const RAYON_DE_FOSSE = 1900;
const RAYON_DE_BASE = 4400;
/** Plus près, le joueur attend ou achète : ce n'est pas de la présence sur la carte. */
const RAYON_DE_FONTAINE = 1500;
const BORD = 2300;
/** Le coude des lanes du haut et du bas, que les bords seuls couperaient. */
const COUDE_DU_HAUT: Lieu = { x: 2400, y: 12500 };
const COUDE_DU_BAS: Lieu = { x: 12500, y: 2400 };
const RAYON_DE_COUDE = 1500;
const COTE_DU_JEU = 14_800;

/** Le nom de l'endroit, à grands traits : les limites sont choisies à l'œil, Riot n'en donne pas. */
export function zoneDe(lieu: Lieu): string {
  const { x, y } = lieu;
  if (distance(lieu, FONTAINES.blue) < RAYON_DE_BASE) return "Base bleue";
  if (distance(lieu, FONTAINES.red) < RAYON_DE_BASE) return "Base rouge";
  if (distance(lieu, DRAGON) < RAYON_DE_FOSSE) return "Dragon";
  if (distance(lieu, BARON) < RAYON_DE_FOSSE) return "Baron";
  if (x < BORD || y > COTE_DU_JEU - BORD || distance(lieu, COUDE_DU_HAUT) < RAYON_DE_COUDE) return "Top";
  if (y < BORD || x > COTE_DU_JEU - BORD || distance(lieu, COUDE_DU_BAS) < RAYON_DE_COUDE) return "Bot";
  if (Math.abs(x - y) < 1300) return "Mid";
  if (Math.abs(x + y - COTE_DU_JEU) < 1500) return "Rivière";
  return x + y < COTE_DU_JEU ? "Jungle bleue" : "Jungle rouge";
}

/** Les kills ou les relevés retenus par les filtres. Les kills dont le lieu est inconnu sont comptés à part. */
export function chaleurDe(replay: Replay, { quoi, cote, joueur, periode }: Filtres) {
  const { joueurs, evenements, positions } = replay;
  const camps = new Map(joueurs.map((j) => [j.joueur, coteDe(j.side)]));
  const { de, a } = PERIODES[periode];
  const garde = (t: number, acteur: number) => t >= de && t < a && (joueur !== null ? acteur === joueur : cote === "tous" || camps.get(acteur) === cote);
  const point = (lieu: Lieu, camp: Cote | null, kill: EvenementDeReplay | null): PointDeChaleur => {
    const [x, y] = surLaCarte(lieu.x, lieu.y);
    return { x, y, zone: zoneDe(lieu), camp, kill };
  };

  if (quoi === "presence") {
    // Un mort n'est pas présent : son relevé est celui de son corps.
    const pistes = new Map(joueurs.map((j) => [j.joueur, pisteDe(replay, j.joueur)]));
    const points = positions.flatMap(({ t, joueur: acteur, x, y }) => {
      const camp = camps.get(acteur) ?? null;
      const enFontaine = camp !== null && distance({ x, y }, FONTAINES[camp]) < RAYON_DE_FONTAINE;
      return garde(t, acteur) && !enFontaine && !placeA(pistes.get(acteur) ?? [], t)?.mort ? [point({ x, y }, camp, null)] : [];
    });
    return { points, sansLieu: 0 };
  }

  const points: PointDeChaleur[] = [];
  let sansLieu = 0;
  for (const e of evenements) {
    // Une exécution (tour, monstre) n'a pas de tueur : c'est une mort, pas un kill.
    const acteur = quoi === "morts" ? e.victime : e.tueur;
    if (e.type !== "kill" || acteur === null || !garde(e.t, acteur)) continue;
    if (e.x === null || e.y === null) sansLieu++;
    else points.push(point({ x: e.x, y: e.y }, camps.get(e.victime ?? 0) ?? null, e));
  }
  return { points, sansLieu };
}

/** Le rayon d'une tache de chaleur, sur l'image de la carte. */
export const RAYON_DE_TACHE = 42;
/** À mi-rayon, une tache garde cette part de son centre ; au bord, plus rien. */
export const PART_A_MI_RAYON = 0.4;
/** Un kill isolé reste tiède, même seul sur la carte. */
const OPACITE_MAX = 0.5;
const OPACITE_DU_PIC = 0.96;

/**
 * L'opacité d'une tache pour que l'endroit le plus chargé arrive juste en haut de la palette : quatre kills et trois
 * cents relevés restent lisibles tous les deux. Des taches superposées font 1 - (1 - opacité)^nombre.
 */
export function opaciteDesTaches(points: Lieu[]): number {
  const poids = (d: number) => {
    const r = d / RAYON_DE_TACHE;
    if (r >= 1) return 0;
    return r < 0.5 ? 1 - 2 * r * (1 - PART_A_MI_RAYON) : 2 * (1 - r) * PART_A_MI_RAYON;
  };
  const pic = Math.max(1, ...points.map((p) => points.reduce((somme, q) => somme + poids(distance(p, q)), 0)));
  return Math.min(OPACITE_MAX, 1 - (1 - OPACITE_DU_PIC) ** (1 / pic));
}

/** Les zones où il se passe le plus de choses, la plus chaude d'abord. */
export function zonesChaudes(points: PointDeChaleur[]): { zone: string; nombre: number }[] {
  const nombres = new Map<string, number>();
  for (const { zone } of points) nombres.set(zone, (nombres.get(zone) ?? 0) + 1);
  return [...nombres].map(([zone, nombre]) => ({ zone, nombre })).sort((a, b) => b.nombre - a.nombre);
}

/** Le kill le plus proche du doigt ou de la souris, dans ce rayon : on vise une zone, pas un point de quelques pixels. */
export function killProche(points: PointDeChaleur[], lieu: Lieu, rayon: number): PointDeChaleur | null {
  let proche: PointDeChaleur | null = null;
  let mini = rayon;
  for (const p of points) {
    const d = distance(p, lieu);
    if (p.kill && d <= mini) [proche, mini] = [p, d];
  }
  return proche;
}

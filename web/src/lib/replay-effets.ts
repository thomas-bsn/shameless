import { type Cote, type EvenementDeReplay, type Lieu, placeA, type Troncon } from "@/lib/replay";

interface Batiment extends Lieu {
  type: "tour" | "inhibiteur" | "nexus";
  side: Cote;
}

const TOURS: Record<Cote, [number, number][]> = {
  blue: [[981, 10441], [1512, 6699], [1169, 4287], [5846, 6396], [5048, 4812], [3651, 3696], [10504, 1029], [6919, 1483], [4281, 1253], [1748, 2270], [2177, 1807]],
  red: [[4318, 13875], [7943, 13411], [10481, 13650], [8955, 8510], [9767, 10113], [11134, 11207], [13866, 4505], [13327, 8226], [13624, 10572], [12611, 13084], [13052, 12612]],
};
const INHIBITEURS: Record<Cote, [number, number][]> = {
  blue: [[1171, 3571], [3203, 3208], [3452, 1236]],
  red: [[11261, 13676], [11598, 11667], [13604, 11316]],
};
const NEXUS: Record<Cote, [number, number]> = { blue: [1551, 1659], red: [13142, 12964] };

/** Les bâtiments debout au début de toute game, à leur place sur la Faille. */
export const BATIMENTS: Batiment[] = (["blue", "red"] as const).flatMap((side) => [
  ...TOURS[side].map(([x, y]) => ({ type: "tour" as const, side, x, y })),
  ...INHIBITEURS[side].map(([x, y]) => ({ type: "inhibiteur" as const, side, x, y })),
  { type: "nexus" as const, side, x: NEXUS[side][0], y: NEXUS[side][1] },
]);

const MEME_BATIMENT = 700;
const RETOUR_DE_L_INHIBITEUR = 300_000;

/** Les instants où chaque bâtiment tombe, dans l'ordre de BATIMENTS. La chute d'un Nexus n'est pas dans la timeline. */
export function chutes(evenements: EvenementDeReplay[]): number[][] {
  const liste: number[][] = BATIMENTS.map(() => []);
  for (const { type, detail, x, y, t } of evenements) {
    if (type !== "batiment" || x === null || y === null) continue;
    const i = BATIMENTS.findIndex((b) => b.type === detail && Math.hypot(b.x - x, b.y - y) < MEME_BATIMENT);
    if (i >= 0) liste[i]!.push(t);
  }
  return liste;
}

/** Un bâtiment à l'instant t, et le temps passé depuis son dernier changement. */
export function etatDuBatiment(batiment: Batiment, tombeA: number[], t: number): { debout: boolean; depuis: number | null } {
  const chute = tombeA.findLast((c) => c <= t);
  if (chute === undefined) return { debout: true, depuis: null };
  const releve = chute + RETOUR_DE_L_INHIBITEUR;
  if (batiment.type === "inhibiteur" && t >= releve) return { debout: true, depuis: t - releve };
  return { debout: false, depuis: t - chute };
}

export const NOMS_DE_SERIE = ["", "", "Doublé", "Triplé", "Quadruplé", "Pentakill"];
const PAUSE_DE_SERIE = 10_000;

/** Le rang de ce kill dans une série du même joueur : 2 pour un doublé, 3 pour un triplé. 0 sans tueur connu. */
export function serieDeKills(evenements: EvenementDeReplay[], i: number): number {
  const { tueur, type } = evenements[i]!;
  if (tueur === null || type !== "kill") return 0;
  let serie = 1;
  let { t } = evenements[i]!;
  for (let j = i - 1; j >= 0 && t - evenements[j]!.t <= PAUSE_DE_SERIE && serie < 5; j--) {
    const e = evenements[j]!;
    if (e.type !== "kill" || e.tueur !== tueur) continue;
    serie++;
    t = e.t;
  }
  return serie;
}

export const POINTS_DE_TRAINEE = 16;

/** Le chemin des dernières `duree` ms, coupé là où le trajet l'est ; vide pour un mort. */
export function trainee(piste: Troncon[], t: number, duree: number): Lieu[] {
  const troncon = piste.findLast((x) => x.de <= t);
  if (!troncon || troncon.retourA !== null) return [];
  const debut = Math.max(t - duree, troncon.de, troncon.points[0]!.t);
  if (t <= debut) return [];
  return Array.from({ length: POINTS_DE_TRAINEE }, (_, i) => placeA(piste, debut + ((t - debut) * i) / (POINTS_DE_TRAINEE - 1))!);
}

/** La mort ou la réapparition la plus récente d'un joueur ; null s'il n'est pas encore mort. */
export function changementA(piste: Troncon[], t: number): { type: "mort" | "retour"; depuis: number } | null {
  const i = piste.findLastIndex((x) => x.de <= t);
  const troncon = piste[i];
  if (!troncon) return null;
  if (troncon.retourA !== null) return { type: "mort", depuis: t - troncon.de };
  const mort = piste.slice(0, i).findLast((x) => x.retourA !== null);
  return mort ? { type: "retour", depuis: t - mort.retourA! } : null;
}

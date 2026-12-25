import { type Cote, distance, FONTAINES, type JoueurDeReplay, type Lieu, pisteDe, placeA, type Replay, type Troncon } from "@/lib/replay";
import { LENTE } from "@/lib/use-regie";

interface UltimeDeVoyage {
  nom: string;
  /** Sa portée aux niveaux 6, 11 et 16. */
  portee: [number, number, number];
  /** Il n'arrive que sur un allié. */
  surUnAllie?: true;
}

const PARTOUT: [number, number, number] = [Infinity, Infinity, Infinity];
/** Les ultimes qui traversent la carte, et leur portée d'après le wiki LoL (patch 26.24). Sous 2 500, le trajet ne se voit pas à cette échelle. */
export const ULTIMES_DE_VOYAGE: Partial<Record<string, UltimeDeVoyage>> = {
  Pantheon: { nom: "Météore", portee: [5500, 5500, 5500] },
  Galio: { nom: "Entrée héroïque", portee: [4000, 4750, 5500], surUnAllie: true },
  TwistedFate: { nom: "Destinée", portee: [5500, 5500, 5500] },
  Ryze: { nom: "Portail transdimensionnel", portee: [3000, 3000, 3000] },
  Shen: { nom: "Soutien indéfectible", portee: PARTOUT, surUnAllie: true },
  Nocturne: { nom: "Paranoïa", portee: [2500, 3250, 4000] },
  Briar: { nom: "Vol mortel", portee: PARTOUT },
  Kled: { nom: "Chaaaaaaaargez !!!", portee: [3500, 4000, 4500] },
  Taliyah: { nom: "Mur de la tisseuse", portee: [2500, 4500, 6500] },
  Sion: { nom: "Assaut inarrêtable", portee: [7500, 7500, 7500] },
};

/** Un passage d'un lieu à un autre sans trajet entre les deux. Son instant est toujours estimé. */
export interface Saut {
  t: number;
  /** D'où il part ; null pour une réapparition. */
  de: Lieu | null;
  vers: Lieu;
  type: "reapparition" | "rappel" | "teleportation" | "ultime" | "inconnu";
  nom?: string;
}

/** Ce qu'on sait d'un joueur pour nommer ses sauts. */
interface Indices {
  /** A-t-il le sort Téléportation ? null si ses sorts sont inconnus. */
  teleportation: boolean | null;
  joueur: JoueurDeReplay;
  niveauA: (t: number) => number | null;
  /** Vrai si un allié en vie est tout près de ce lieu à cet instant. */
  allieEn: (lieu: Lieu, t: number) => boolean;
}

/** L'imprécision d'un relevé et d'un lieu de kill. */
const JEU = 800;

/** L'ultime qui peut expliquer ce saut ; null dès qu'un indice s'y oppose. */
function ultimePossible({ joueur, niveauA, allieEn }: Indices, de: Lieu, vers: Lieu, t: number): UltimeDeVoyage | null {
  const ultime = ULTIMES_DE_VOYAGE[joueur.championId ?? ""];
  if (!ultime) return null;
  const niveau = niveauA(t);
  if (niveau !== null && niveau < 6) return null;
  const rang = niveau === null || niveau >= 16 ? 2 : niveau >= 11 ? 1 : 0;
  if (distance(de, vers) > ultime.portee[rang]! + JEU) return null;
  return ultime.surUnAllie && !allieEn(vers, t) ? null : ultime;
}

/** Les sauts d'un joueur, tirés des coupures de sa piste. Un sort n'est nommé que si lui seul peut expliquer le saut. */
export function sautsDe(piste: Troncon[], cote: Cote, indices: Indices): Saut[] {
  return piste.slice(1).flatMap((troncon, i): Saut[] => {
    const avant = piste[i]!;
    const vers = troncon.points[0]!;
    const { de: t } = troncon;
    if (troncon.retourA !== null) return [];
    if (avant.retourA !== null) return [{ t, de: null, vers, type: "reapparition" }];
    const de = avant.points.at(-1)!;
    if (distance(vers, FONTAINES[cote]) < JEU) return [{ t, de, vers, type: "rappel" }];
    const ultime = ultimePossible(indices, de, vers, t);
    // Sans connaître ses sorts, on ne peut pas écarter la Téléportation.
    if (ultime && indices.teleportation === false) return [{ t, de, vers, type: "ultime", nom: ultime.nom }];
    if (!ultime && indices.teleportation) return [{ t, de, vers, type: "teleportation", nom: "Téléportation" }];
    return [{ t, de, vers, type: "inconnu" }];
  });
}

/** Les sauts de tous les joueurs, dans l'ordre de `replay.joueurs`. */
export function sautsDuReplay(replay: Replay, teleporteurs: Partial<Record<number, boolean | null>>): Saut[][] {
  const pistes = replay.joueurs.map((j) => pisteDe(replay, j.joueur));
  return replay.joueurs.map((joueur, i) =>
    joueur.side !== "blue" && joueur.side !== "red"
      ? []
      : sautsDe(pistes[i]!, joueur.side, {
          joueur,
          teleportation: teleporteurs[joueur.joueur] ?? null,
          niveauA: (t) => replay.mesures.findLast((m) => m.joueur === joueur.joueur && m.t <= t)?.niveau ?? null,
          allieEn: (lieu, t) =>
            replay.joueurs.some((autre, k) => {
              const place = k !== i && autre.side === joueur.side ? placeA(pistes[k]!, t) : null;
              return !!place && !place.mort && distance(place, lieu) < 1500;
            }),
        }),
  );
}

/** La demi-durée d'un voyage, en ms de jeu : un ultime a plus à montrer ; en accéléré elle s'allonge, sans jamais s'éterniser. */
export const dureeDuVoyage = ({ type }: Saut, vitesse: number) => Math.min(20_000, Math.max(LENTE, vitesse) * (type === "ultime" ? 1600 : 1100));

/** Ce que fait un pion à l'instant t : il part, il arrive, ou null. `p` va de 0 à 1 et ne dépend que de t. */
export function voyageA(sauts: Saut[], t: number, vitesse: number): { saut: Saut; phase: "depart" | "arrivee"; p: number } | null {
  const arrive = sauts.findLast((s) => s.t <= t);
  if (arrive && t - arrive.t < dureeDuVoyage(arrive, vitesse)) return { saut: arrive, phase: "arrivee", p: (t - arrive.t) / dureeDuVoyage(arrive, vitesse) };
  const part = sauts.find((s) => s.t > t);
  return part?.de && part.t - t < dureeDuVoyage(part, vitesse) ? { saut: part, phase: "depart", p: 1 - (part.t - t) / dureeDuVoyage(part, vitesse) } : null;
}

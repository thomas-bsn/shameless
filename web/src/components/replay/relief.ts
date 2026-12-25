import { CARTE_URL } from "@/components/replay/carte-replay";
import { aUnSegment } from "@/components/replay/geographie";
import { COTE_CARTE } from "@/lib/replay";

export const TERRAIN = { vide: 0, mur: 1, sol: 2, riviere: 3, base: 4 } as const;

/** Le terrain de chaque pixel de l'image officielle de la carte : le noir qui touche un bord est le vide, l'autre un mur. */
export function classerPixels(rgba: Uint8ClampedArray, n: number): Uint8Array {
  const terrain = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const [r, v, b] = [rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!];
    // Les bords de la rivière ont la teinte des bases : une base ne se cherche que dans son coin.
    const [x, y] = [i % n, Math.floor(i / n)];
    const coin = Math.min(Math.hypot(x, n - y), Math.hypot(n - x, y)) < n / 2;
    terrain[i] = r + v + b < 90 ? TERRAIN.mur : v > r + 60 ? TERRAIN.riviere : coin && (b > r + 5 || r > v + 25) ? TERRAIN.base : TERRAIN.sol;
  }
  const aVoir: number[] = [];
  for (let i = 0; i < n; i++) aVoir.push(i, n * (n - 1) + i, i * n, i * n + n - 1);
  while (aVoir.length > 0) {
    const i = aVoir.pop()!;
    if (terrain[i] !== TERRAIN.mur) continue;
    terrain[i] = TERRAIN.vide;
    const x = i % n;
    if (x > 0) aVoir.push(i - 1);
    if (x < n - 1) aVoir.push(i + 1);
    if (i >= n) aVoir.push(i - n);
    if (i < n * (n - 1)) aVoir.push(i + n);
  }
  return terrain;
}

/** Une moyenne glissante sur un carré de 2r + 1, appliquée deux fois : les falaises deviennent des pentes. */
function adoucir(source: Float32Array, n: number, r: number): Float32Array {
  let avant = source;
  for (let passe = 0; passe < 4; passe++) {
    const apres = new Float32Array(n * n);
    const [pas, ligne] = passe % 2 ? [n, 1] : [1, n];
    for (let l = 0; l < n; l++)
      for (let i = 0; i < n; i++) {
        let somme = 0;
        for (let k = -r; k <= r; k++) somme += avant[l * ligne + Math.max(0, Math.min(n - 1, i + k)) * pas]!;
        apres[l * ligne + i * pas] = somme / (2 * r + 1);
      }
    avant = apres;
  }
  return avant;
}

/** La hauteur du sol en un point de la carte (0 à 512). */
export type Hauteur = (x: number, y: number) => number;

export interface Relief {
  /** La part d'un genre de terrain en un point, de 0 à 1. */
  part: (genre: number, x: number, y: number) => number;
  /** Mur, rivière, base et chemin de lane, un par canal : ce que lit la matière du sol. */
  masque: Uint8Array;
}

/** Les trois lanes, d'une base à l'autre : l'image ne les distingue pas des chemins de la jungle. */
const LANES = [[[46, 440], [46, 74], [74, 46], [440, 46]], [[70, 442], [442, 70]], [[72, 466], [438, 466], [466, 438], [466, 72]]];
const surUneLane = (x: number, y: number) =>
  LANES.some((lane) =>
    lane.slice(1).some(([bx, by], i) => aUnSegment(x, y, [...lane[i]!, bx!, by!]) < 11),
  );

let relief: Promise<Relief> | undefined;

/** Le relief, construit une seule fois à partir de l'image 2D de Data Dragon. */
export function chargerRelief(): Promise<Relief> {
  relief ??= construire().catch((erreur: unknown) => {
    relief = undefined;
    throw erreur;
  });
  return relief;
}

async function construire(): Promise<Relief> {
  const n = COTE_CARTE;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = CARTE_URL;
  await image.decode();
  const toile = document.createElement("canvas");
  toile.width = toile.height = n;
  const crayon = toile.getContext("2d")!;
  crayon.drawImage(image, 0, 0, n, n);
  const officiels = crayon.getImageData(0, 0, n, n).data;
  const terrain = classerPixels(officiels, n);

  // Sur l'image, la rivière se fond peu à peu dans les lanes : le gué garde ce fondu.
  const eau = (i: number) => Math.max(0, Math.min(1, (officiels[i * 4 + 2]! - officiels[i * 4]!) / 130));
  const partDe = (t: number, genre: number, i: number) => (t !== TERRAIN.sol && t !== TERRAIN.riviere ? Number(t === genre) : genre === TERRAIN.riviere ? eau(i) : genre === TERRAIN.sol ? 1 - eau(i) : 0);
  const parts = Object.values(TERRAIN).map((genre) => adoucir(Float32Array.from(terrain, (t, i) => partDe(t, genre, i)), n, 1));

  const lanes = adoucir(Float32Array.from(terrain, (t, i) => Number(t !== TERRAIN.vide && surUneLane(i % n, Math.floor(i / n)))), n, 2);
  const masque = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) [parts[TERRAIN.mur]!, parts[TERRAIN.riviere]!, parts[TERRAIN.base]!, lanes].forEach((part, c) => (masque[i * 4 + c] = part[i]! * 255));

  const lire = (grille: Float32Array, x: number, y: number) => {
    const borne = (v: number) => Math.max(0, Math.min(n - 1.001, v));
    const [bx, by] = [borne(x), borne(y)];
    const [i, j] = [Math.floor(bx), Math.floor(by)];
    const [u, v] = [bx - i, by - j];
    const k = j * n + i;
    return (grille[k]! * (1 - u) + grille[k + 1]! * u) * (1 - v) + (grille[k + n]! * (1 - u) + grille[k + n + 1]! * u) * v;
  };
  return { masque, part: (genre, x, y) => lire(parts[genre]!, x, y) };
}

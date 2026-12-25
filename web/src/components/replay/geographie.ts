import { BATIMENTS } from "@/lib/replay-effets";
import { surLaCarte } from "@/lib/replay";

/** Un buisson : une bande arrondie de (x1, y1) à (x2, y2), de demi-largeur r, sur la carte (0 à 512). */
type Buisson = [x1: number, y1: number, x2: number, y2: number, r: number];

/** Les 39 buissons de la Faille, placés à la main en regardant la carte du wiki : leur forme et leur taille sont approchées. */
export const BUISSONS: Buisson[] = [
  // Lane du haut et alcôve.
  [31, 223, 31, 243, 4], [43, 86, 46, 98, 6], [58, 64, 66, 77, 6], [79, 50, 90, 57, 6], [245, 31, 258, 31, 5],
  // Rivière du haut.
  [114, 126, 118, 131, 4.5], [165, 213, 174, 220, 5.5], [203, 236, 231, 211, 4.5],
  // Jungle rouge du haut.
  [146, 100, 151, 111, 5.5], [180, 60, 181, 69, 6], [215, 152, 216, 166, 4], [221, 120, 236, 118, 4.5], [267, 108, 282, 105, 5.5], [282, 155, 283, 167, 4.5], [311, 121, 322, 117, 5],
  // Jungle bleue du haut.
  [76, 174, 83, 182, 5.5], [105, 191, 108, 202, 4.5], [115, 245, 122, 242, 4.5], [166, 259, 167, 270, 4],
  // Jungle rouge du bas.
  [341, 235, 343, 251, 4], [342, 301, 350, 308, 5.5], [388, 266, 400, 265, 4], [400, 299, 404, 311, 4.5], [413, 344, 420, 351, 5], [443, 302, 445, 315, 4],
  // Jungle bleue du bas.
  [192, 393, 201, 393, 5.5], [227, 345, 227, 356, 4.5], [230, 405, 242, 404, 5], [275, 391, 289, 387, 5], [296, 347, 297, 360, 4], [315, 437, 321, 445, 5.5], [355, 402, 363, 410, 6],
  // Rivière du bas.
  [283, 305, 311, 280, 4.5], [395, 377, 398, 382, 4.5],
  // Lane du bas et alcôve.
  [265, 481, 281, 481, 4.5], [420, 461, 434, 455, 6], [442, 439, 452, 445, 5.5], [463, 415, 467, 431, 6], [481, 255, 481, 275, 4],
];

/** Les douze camps de la jungle, sur la carte. */
export const CAMPS: [number, number][] = [
  [130, 237], [78, 221], [130, 289], [245, 330], [268, 377], [290, 425],
  [385, 275], [433, 290], [383, 223], [268, 181], [245, 135], [223, 85],
];

/** Les fosses du Baron et du dragon, au centre du cercle dessiné sur la carte officielle. */
export const FOSSES = { baron: [170, 151], dragon: [343, 361] } as const;

/** Les murets des bases, entre les portes. */
export const MURETS: [number, number][][] = [
  [[63, 342], [88, 344]], [[104, 349], [129, 361]], [[155, 383], [165, 402]], [[168, 420], [170, 448]],
  [[343, 64], [346, 93]], [[349, 104], [357, 132]], [[384, 153], [405, 162]], [[425, 168], [451, 173]],
];

/** Vrai à moins de `r` d'un bâtiment. */
export const pres = (x: number, y: number, r: number) =>
  BATIMENTS.some((b) => {
    const [bx, by] = surLaCarte(b.x, b.y);
    return Math.hypot(bx - x, by - y) < r;
  });

/** La distance d'un point à un segment. */
export function aUnSegment(x: number, y: number, [ax, ay, bx, by]: readonly number[]) {
  const [dx, dy] = [bx! - ax!, by! - ay!];
  const u = Math.max(0, Math.min(1, ((x - ax!) * dx + (y - ay!) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax! - u * dx, y - ay! - u * dy);
}

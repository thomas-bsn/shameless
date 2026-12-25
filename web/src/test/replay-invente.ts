import type { Cote, EvenementDeReplay, Replay } from "@/lib/replay";

// Une game entièrement inventée de 10 minutes, pour la page de dev et les tests.
const MIN = 60_000;
const PRENOMS = ["Alix", "Bao", "Camille", "Driss", "Elio", "Farah", "Gaspard", "Hana", "Ilan", "Jade"];
const CHAMPIONS = ["Garen", "LeeSin", "Ahri", "Jinx", "Thresh", "Darius", "Vi", "Syndra", "Ashe", null];

/** Le coin de chaque rôle côté bleu : top, jungle, mid, bas, bas. Le côté rouge y vient en face. */
const COINS: Record<Cote, [number, number][]> = {
  blue: [[1700, 11200], [7300, 4000], [6700, 6600], [11200, 1500], [10600, 1200]],
  red: [[2700, 12600], [7600, 10800], [8100, 8200], [13300, 3100], [13500, 3900]],
};
const FONTAINE: Record<Cote, [number, number]> = { blue: [400, 400], red: [14300, 14400] };

const joueurs = PRENOMS.map((prenom, i) => ({
  joueur: i + 1,
  playerId: null,
  prenom,
  championId: CHAMPIONS[i]!,
  equipe: i < 5 ? ("A" as const) : ("B" as const),
  side: i < 5 ? ("blue" as const) : ("red" as const),
}));

const minutes = Array.from({ length: 11 }, (_, m) => m);

const kill = (t: number, x: number, y: number, tueur: number, victime: number, assistants: number[] = []): EvenementDeReplay => ({
  t, type: "kill", x, y, side: tueur <= 5 ? "blue" : "red", detail: null, tueur, victime, assistants, element: null,
});

export const replayInvente: Replay = {
  gameId: 0,
  dureeMs: 10 * MIN,
  trajetsEstimes: true,
  joueurs,
  positions: minutes.flatMap((m) =>
    joueurs.map(({ joueur, side }, i) => {
      // Un retour base chacun, jamais tous à la même minute.
      const [x, y] = m === 0 || m === 4 + (i % 5) ? FONTAINE[side] : COINS[side][i % 5]!;
      return { t: m * MIN, joueur, x: x + ((m * 137 + i * 91) % 500), y: y + ((m * 211 + i * 53) % 500) };
    }),
  ),
  mesures: minutes.flatMap((m) => joueurs.map(({ joueur }, i) => ({ t: m * MIN, joueur, or: 500 + m * (330 + ((i * 47 + m * 13) % 90)), cs: m * (4 + (i % 4)), niveau: Math.min(18, 1 + m) }))),
  evenements: [
    kill(165_000, 7400, 7300, 2, 8, [3]),
    kill(250_000, 12300, 2300, 9, 4, [10]),
    { t: 312_000, type: "objectif", x: 9800, y: 4400, side: "blue", detail: "dragon", element: "fire", tueur: 2, victime: null, assistants: [] },
    kill(425_000, 4900, 10200, 7, 1),
    kill(429_000, 5100, 10500, 3, 7, [2]),
    kill(434_000, 5300, 10100, 3, 6),
    { t: 446_000, type: "objectif", x: 5000, y: 10400, side: "blue", detail: "herald", element: null, tueur: 2, victime: null, assistants: [] },
    { t: 520_000, type: "batiment", x: 981, y: 10441, side: "red", detail: "tour", element: null, tueur: 6, victime: null, assistants: [] },
    kill(560_000, 8900, 8700, 5, 8, [3, 4]),
  ],
};

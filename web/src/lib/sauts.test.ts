import type { EvenementDeReplay, JoueurDeReplay, Replay } from "@/lib/replay";
import { sautsDuReplay, voyageA } from "@/lib/sauts";

type Releve = [seconde: number, x: number, y: number];
const kill = (seconde: number, tueur: number, victime: number, x: number, y: number): EvenementDeReplay => ({
  t: seconde * 1000, type: "kill", x, y, side: "blue", detail: null, element: null, tueur, victime, assistants: [],
});

/** Une game inventée : le joueur 1 est celui qu'on observe, le 2 est son allié. */
function sauts(releves: Releve[], { champion = "Garen", teleportation = false, niveau = 11, allie = [], evenements = [], rates = true }: { champion?: string; teleportation?: boolean | null; niveau?: number | null; allie?: Releve[]; evenements?: EvenementDeReplay[]; rates?: boolean } = {}) {
  const joueur = (numero: number, championId: string): JoueurDeReplay => ({ joueur: numero, playerId: null, prenom: "Alix", championId, equipe: "A", side: "blue" });
  const positions = (numero: number, liste: Releve[]) => liste.map(([s, x, y]) => ({ t: s * 1000, joueur: numero, x, y }));
  const replay: Replay = {
    gameId: 0, dureeMs: 600_000, trajetsEstimes: true,
    joueurs: [joueur(1, champion), joueur(2, "Ashe")],
    positions: [...positions(1, releves), ...positions(2, allie)].sort((a, b) => a.t - b.t),
    mesures: rates ? [{ t: 0, joueur: 1, or: 0, cs: 0, niveau }] : [],
    evenements,
  };
  return sautsDuReplay(replay, { 1: teleportation })[0]!.map(({ type, nom }) => nom ?? type);
}
const TOP: [number, number] = [1800, 11000];
const BOT: [number, number] = [12300, 2600];

it("ne voit pas de saut dans une course rapide mais possible", () => {
  expect(sauts([[0, ...TOP], [60, ...BOT]], { teleportation: true })).toEqual([]);
  // 5 500 en 10 s : un champion lancé peut le faire.
  expect(sauts([[0, 3000, 6000], [10, 8500, 6000]], { teleportation: true })).toEqual([]);
});

it("reconnaît le rappel et la réapparition", () => {
  expect(sauts([[0, ...TOP], [60, 600, 700]])).toEqual(["rappel"]);
  expect(sauts([[0, 7000, 7000], [120, 6000, 6000]], { evenements: [kill(20, 6, 1, 7000, 7000)] })).toEqual(["reapparition"]);
});

it("ne nomme la Téléportation que pour qui a le sort", () => {
  const trajet: Releve[] = [[0, ...TOP], [5, ...BOT]];
  expect(sauts(trajet, { teleportation: true })).toEqual(["Téléportation"]);
  expect(sauts(trajet, { teleportation: false })).toEqual(["inconnu"]);
  expect(sauts(trajet, { teleportation: null })).toEqual(["inconnu"]);
});

describe("ultimes de voyage", () => {
  const vol: Releve[] = [[0, 5000, 8000], [2, 9000, 5500]];
  it("nomme l'ultime du champion s'il tient dans sa portée", () => {
    expect(sauts(vol, { champion: "Pantheon" })).toEqual(["Météore"]);
    expect(sauts(vol, { champion: "Pantheon", rates: false })).toEqual(["Météore"]);
    expect(sauts([[0, ...TOP], [2, ...BOT]], { champion: "Pantheon" })).toEqual(["inconnu"]);
  });
  it("reste neutre avant le niveau 6, avec la Téléportation, ou si les sorts sont inconnus", () => {
    expect(sauts(vol, { champion: "Pantheon", niveau: 5 })).toEqual(["inconnu"]);
    expect(sauts(vol, { champion: "Pantheon", teleportation: true })).toEqual(["inconnu"]);
    expect(sauts(vol, { champion: "Pantheon", teleportation: null })).toEqual(["inconnu"]);
  });
  it("suit la portée du rang", () => {
    expect(sauts([[0, 5000, 8000], [1, 8900, 8000]], { champion: "Nocturne", niveau: 6 })).toEqual(["inconnu"]);
    expect(sauts([[0, 5000, 8000], [1, 8900, 8000]], { champion: "Nocturne", niveau: 16 })).toEqual(["Paranoïa"]);
  });
  it("demande un allié à l'arrivée pour Shen", () => {
    const trajet: Releve[] = [[0, ...TOP], [4, ...BOT]];
    expect(sauts(trajet, { champion: "Shen" })).toEqual(["inconnu"]);
    expect(sauts(trajet, { champion: "Shen", allie: [[0, ...BOT], [4, ...BOT]] })).toEqual(["Soutien indéfectible"]);
  });
});

it("ne prend pas un kill à très longue portée pour un voyage", () => {
  expect(sauts([[0, ...TOP], [60, 2000, 10500]], { evenements: [kill(3, 1, 6, ...BOT)], teleportation: true })).toEqual([]);
});

it("ne sait rien dire d'un joueur sans relevé", () => {
  expect(sauts([], { teleportation: true })).toEqual([]);
});

it("situe le départ et l'arrivée d'après le seul instant lu, sans rien laisser derrière", () => {
  const saut = { t: 10_000, de: { x: 0, y: 0 }, vers: { x: 9000, y: 0 }, type: "teleportation" as const };
  expect(voyageA([saut], 5500, 4)).toBeNull();
  expect(voyageA([saut], 9000, 4)).toMatchObject({ phase: "depart", p: 1 - 1000 / 4400 });
  expect(voyageA([saut], 11_000, 4)).toMatchObject({ phase: "arrivee", p: 1000 / 4400 });
  expect(voyageA([saut], 14_500, 4)).toBeNull();
  expect(voyageA([{ ...saut, de: null, type: "reapparition" }], 9000, 4)).toBeNull();
});

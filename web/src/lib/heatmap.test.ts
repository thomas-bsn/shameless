import { chaleurDe, type Filtres, opaciteDesTaches, zoneDe, zonesChaudes } from "@/lib/heatmap";
import { replayInvente } from "@/test/replay-invente";

const filtres = (f: Partial<Filtres> = {}): Filtres => ({ quoi: "morts", cote: "tous", joueur: null, periode: "tout", ...f });
const nombre = (f?: Partial<Filtres>) => chaleurDe(replayInvente, filtres(f)).points.length;

describe("chaleurDe", () => {
  it("ne garde que les kills, pas les objectifs ni les bâtiments", () => expect(nombre()).toBe(6));
  it("sépare ceux qui meurent de ceux qui tuent", () => {
    expect(nombre({ cote: "blue" })).toBe(2);
    expect(nombre({ cote: "blue", quoi: "kills" })).toBe(4);
  });
  it("filtre par joueur", () => {
    expect(nombre({ joueur: 8 })).toBe(2);
    expect(nombre({ joueur: 3, quoi: "kills" })).toBe(2);
  });
  it("filtre par période", () => {
    expect(nombre({ periode: "debut" })).toBe(6);
    expect(nombre({ periode: "milieu" })).toBe(0);
  });
  it("la présence compte les relevés, sauf ceux pris à la fontaine", () => {
    // Onze relevés par joueur, dont deux à la fontaine : le départ et un retour base.
    expect(nombre({ quoi: "presence", joueur: 1 })).toBe(9);
    expect(nombre({ quoi: "presence", cote: "red" })).toBe(45);
    expect(nombre({ quoi: "presence", periode: "milieu" })).toBe(0);
  });
  it("la présence ne compte pas le relevé d'un corps", () => {
    const corps = replayInvente.positions.find((p) => p.joueur === 1 && p.t === 120_000)!;
    const mort = { ...replayInvente.evenements[0]!, t: 118_000, x: corps.x, y: corps.y, tueur: 6, victime: 1, assistants: [] };
    const replay = { ...replayInvente, evenements: [mort, ...replayInvente.evenements] };
    expect(chaleurDe(replay, filtres({ quoi: "presence", joueur: 1 })).points).toHaveLength(8);
  });
  it("compte à part un kill sans lieu, et une exécution comme une mort seulement", () => {
    const kill = replayInvente.evenements[0]!;
    const replay = { ...replayInvente, evenements: [{ ...kill, x: null }, { ...kill, tueur: null, side: null }] };
    expect(chaleurDe(replay, filtres())).toMatchObject({ sansLieu: 1, points: [{ camp: "red" }] });
    expect(chaleurDe(replay, filtres({ quoi: "kills" }))).toEqual({ sansLieu: 1, points: [] });
  });
});

it.each([
  ["Base bleue", 1500, 1500], ["Base rouge", 13300, 13300], ["Dragon", 9800, 4400], ["Baron", 5000, 10400], ["Top", 1500, 11000],
  ["Top", 3000, 12000], ["Bot", 12300, 1800], ["Bot", 12300, 2300], ["Mid", 7400, 7300], ["Jungle bleue", 7300, 4000], ["Jungle rouge", 7600, 10800],
])("zoneDe : %s", (zone, x, y) => expect(zoneDe({ x, y })).toBe(zone));

it("zonesChaudes classe de la plus chaude à la moins chaude", () => {
  const p = (zone: string) => ({ x: 0, y: 0, zone, camp: null, kill: null });
  expect(zonesChaudes([p("Mid"), p("Bot"), p("Bot")])).toEqual([{ zone: "Bot", nombre: 2 }, { zone: "Mid", nombre: 1 }]);
});

describe("opaciteDesTaches", () => {
  const pile = (n: number) => Array.from({ length: n }, () => ({ x: 100, y: 100 }));
  const auPic = (n: number) => 1 - (1 - opaciteDesTaches(pile(n))) ** n;
  it("laisse un kill isolé tiède", () => expect(opaciteDesTaches(pile(1))).toBe(0.5));
  it("ne sature pas, même avec beaucoup de points au même endroit", () => {
    expect(auPic(10)).toBeCloseTo(0.96);
    expect(auPic(200)).toBeCloseTo(0.96);
  });
  it("accepte une carte vide", () => expect(opaciteDesTaches([])).toBe(0.5));
});

import { bilanA, ecarter, type EvenementDeReplay, moments, pisteDe, placeA, type Replay, surLaCarte } from "@/lib/replay";

const MIN = 60_000;
const FONTAINE_BLEUE = { x: 400, y: 400 };

const evenement = (e: Partial<EvenementDeReplay>): EvenementDeReplay => ({
  t: 0, type: "kill", x: null, y: null, side: null, detail: null, tueur: null, victime: null, assistants: [], element: null, ...e,
});

/** Une game inventée : le joueur 1 est bleu, le joueur 6 est rouge. */
const replay = (r: Partial<Replay> = {}): Replay => ({
  gameId: 1,
  dureeMs: 10 * MIN,
  trajetsEstimes: true,
  joueurs: [
    { joueur: 1, playerId: null, prenom: "Alix", championId: "LeeSin", skin: null, equipe: "A", side: "blue" },
    { joueur: 6, playerId: null, prenom: "Farah", championId: null, skin: null, equipe: "B", side: "red" },
  ],
  positions: [],
  mesures: [],
  evenements: [],
  ...r,
});
const place = (r: Replay, joueur: number, t: number) => placeA(pisteDe(r, joueur), t);
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("interpolation", () => {
  const r = replay({
    positions: [
      { t: 5 * MIN, joueur: 1, x: 6000, y: 6000 },
      { t: 6 * MIN, joueur: 1, x: 9000, y: 8000 },
      { t: 7 * MIN, joueur: 1, x: 9000, y: 8000 },
    ],
  });

  it("passe par chaque relevé", () => {
    expect(place(r, 1, 5 * MIN)).toMatchObject({ x: 6000, y: 6000, mort: false });
    expect(place(r, 1, 6 * MIN)).toMatchObject({ x: 9000, y: 8000 });
  });

  it("avance entre deux relevés, sans à-coup ni dépassement", () => {
    let avant = 6000;
    for (let t = 5 * MIN; t <= 7 * MIN; t += 500) {
      const { x } = place(r, 1, t)!;
      expect(x).toBeGreaterThanOrEqual(avant - 0.001);
      expect(x).toBeLessThanOrEqual(9000.001);
      expect(x - avant).toBeLessThan(60);
      avant = x;
    }
  });

  it("reste sur place avant le premier relevé et après le dernier", () => {
    expect(place(r, 1, 0)).toMatchObject({ x: 6000, y: 6000 });
    expect(place(r, 1, 9 * MIN)).toMatchObject({ x: 9000, y: 8000 });
  });

  it("passe par le lieu d'un kill, pour le tueur", () => {
    const avecKill = { ...r, evenements: [evenement({ t: 5.5 * MIN, x: 7000, y: 9000, tueur: 1, victime: 6 })] };
    expect(place(avecKill, 1, 5.5 * MIN)).toMatchObject({ x: 7000, y: 9000, mort: false });
  });

  it("passe par le lieu d'un kill, pour qui y assiste", () => {
    const avecAssist = { ...r, evenements: [evenement({ t: 5.5 * MIN, x: 7000, y: 9000, tueur: 2, victime: 6, assistants: [1] })] };
    expect(place(avecAssist, 1, 5.5 * MIN)).toMatchObject({ x: 7000, y: 9000, mort: false });
  });

  it("ignore un kill à distance, trop loin des relevés qui l'entourent", () => {
    const aDistance = {
      ...r,
      positions: [{ t: 5 * MIN, joueur: 1, x: 6000, y: 6000 }, { t: 5 * MIN + 10_000, joueur: 1, x: 6100, y: 6000 }],
      evenements: [evenement({ t: 5 * MIN + 5000, x: 13000, y: 2000, tueur: 1, victime: 6 })],
    };
    expect(place(aDistance, 1, 5 * MIN + 5000)!.x).toBeLessThan(6200);
  });

  it("saute au lieu de glisser quand le trajet est impossible à pied", () => {
    const teleporte = replay({
      positions: [{ t: 5 * MIN, joueur: 1, x: 13000, y: 2000 }, { t: 5 * MIN + 10_000, joueur: 1, x: 2000, y: 13000 }],
    });
    for (let t = 5 * MIN; t <= 5 * MIN + 10_000; t += 100) expect([2000, 13000]).toContain(place(teleporte, 1, t)!.x);
  });
});

describe("morts", () => {
  const mort = evenement({ t: 5.5 * MIN, x: 7000, y: 9000, tueur: 6, victime: 1 });
  const r = replay({
    positions: [{ t: 5 * MIN, joueur: 1, x: 6000, y: 6000 }, { t: 7 * MIN, joueur: 1, x: 5000, y: 5000 }],
    evenements: [mort],
  });

  it("laisse le corps sur place, puis fait réapparaître en base", () => {
    const corps = place(r, 1, 5.5 * MIN)!;
    expect(corps).toMatchObject({ x: 7000, y: 9000, mort: true });
    expect(corps.retourA).toBeGreaterThan(5.5 * MIN + 10_000);
    expect(place(r, 1, corps.retourA! - 1)).toMatchObject({ x: 7000, y: 9000, mort: true });
    expect(place(r, 1, corps.retourA!)).toMatchObject({ ...FONTAINE_BLEUE, mort: false });
  });

  it("allonge l'attente avec le temps de jeu", () => {
    const attente = (t: number) => {
      const p = place(replay({ dureeMs: 60 * MIN, evenements: [{ ...mort, t }] }), 1, t)!;
      return p.retourA! - t;
    };
    expect(attente(3 * MIN)).toBeLessThan(20_000);
    expect(attente(35 * MIN)).toBeGreaterThan(45_000);
  });

  it("suit le niveau quand il est connu", () => {
    const attente = (t: number, niveau: number) =>
      place({ ...r, evenements: [{ ...mort, t }], mesures: [{ t: 0, joueur: 1, or: 0, cs: 0, niveau }] }, 1, t)!.retourA! - t;
    expect(attente(8 * MIN, 6)).toBe(16_000);
    expect(attente(29 * MIN, 18)).toBeCloseTo(52_500 * 1.119);
  });

  it("garde le corps au sol tant qu'un relevé l'y montre, même après un kill posthume", () => {
    const releves = [...r.positions, { t: 5.5 * MIN + 25_000, joueur: 1, x: 7000, y: 9000 }].sort((a, b) => a.t - b.t);
    const posthume = evenement({ t: 5.5 * MIN + 2000, x: 7900, y: 9900, tueur: 1, victime: 6 });
    const encoreMort = { ...r, positions: releves, evenements: [mort, posthume] };
    expect(place(encoreMort, 1, 5.5 * MIN + 2000)).toMatchObject({ x: 7000, y: 9000, mort: true });
    expect(place(encoreMort, 1, 5.5 * MIN + 25_000)).toMatchObject({ x: 7000, y: 9000, mort: true });
  });

  it("ne fait pas bouger le corps quand un relevé tombe pendant la mort", () => {
    const releve = { ...r, positions: [...r.positions, { t: 5.5 * MIN + 5000, joueur: 1, x: 7000, y: 9000 }] };
    expect(place(releve, 1, 5.5 * MIN + 8000)).toMatchObject({ x: 7000, y: 9000, mort: true });
  });

  it("avance la réapparition quand un relevé prouve que le joueur est revenu", () => {
    const revenu = { ...r, positions: [r.positions[0]!, { t: 5.5 * MIN + 10_000, joueur: 1, x: 500, y: 500 }] };
    expect(place(revenu, 1, 5.5 * MIN + 10_000)).toMatchObject({ x: 500, y: 500, mort: false });
  });

  it("tue sur place quand le kill n'a pas de lieu", () => {
    const sansLieu = { ...r, evenements: [{ ...mort, x: null, y: null }] };
    expect(place(sansLieu, 1, 5.5 * MIN)).toMatchObject({ x: 6000, y: 6000, mort: true });
  });

  it("compte deux morts rapprochées", () => {
    const deux = { ...r, evenements: [mort, { ...mort, t: 5.5 * MIN + 9000, x: 1000, y: 3000 }] };
    expect(place(deux, 1, 5.5 * MIN + 9000)).toMatchObject({ x: 1000, y: 3000, mort: true });
  });
});

describe("retours base", () => {
  it.each([
    ["bleue", 1, 13000, 2000, 600, 700],
    ["rouge", 6, 2000, 13000, 14300, 14200],
  ])("coupe le trajet vers la base %s", (_, joueur, x, y, baseX, baseY) => {
    const r = replay({ positions: [{ t: 5 * MIN, joueur, x, y }, { t: 6 * MIN, joueur, x: baseX, y: baseY }] });
    const base = { x: baseX, y: baseY };
    for (let t = 5 * MIN; t <= 6 * MIN; t += 250) {
      const p = place(r, joueur, t)!;
      expect(Math.min(distance(p, { x, y }), distance(p, base))).toBeLessThan(700);
    }
    expect(place(r, joueur, 6 * MIN)).toMatchObject(base);
  });

  it("repart de la base à pied, sans coupure", () => {
    const r = replay({ positions: [{ t: 5 * MIN, joueur: 1, x: 600, y: 700 }, { t: 6 * MIN, joueur: 1, x: 7000, y: 7000 }] });
    const milieu = place(r, 1, 5.5 * MIN)!;
    expect(milieu.x).toBeGreaterThan(2000);
    expect(milieu.x).toBeLessThan(6000);
  });
});

describe("données manquantes", () => {
  it("n'invente pas de place à un joueur sans position", () => {
    expect(place(replay(), 1, MIN)).toBeNull();
    expect(place(replay({ evenements: [evenement({ t: MIN, tueur: 6, victime: 1 })] }), 1, 0)).toBeNull();
    expect(place(replay(), 99, MIN)).toBeNull();
  });

  it("se contente d'un seul relevé", () => {
    const r = replay({ positions: [{ t: 0, joueur: 1, x: 500, y: 600 }] });
    expect(place(r, 1, 4 * MIN)).toEqual({ x: 500, y: 600, mort: false, retourA: null });
  });
});

it("met l'origine du jeu en bas à gauche de l'écran", () => {
  const [gauche, bas] = surLaCarte(0, 0);
  const [droite, haut] = surLaCarte(14800, 14800);
  expect(gauche).toBeLessThan(20);
  expect(bas).toBeGreaterThan(492);
  expect(droite).toBeGreaterThan(492);
  expect(haut).toBeLessThan(20);
});

describe("bilan à l'instant t", () => {
  const r = replay({
    mesures: [{ t: MIN, joueur: 1, or: 900, cs: 8, niveau: null }, { t: 2 * MIN, joueur: 1, or: 1500, cs: 17, niveau: null }],
    evenements: [
      evenement({ t: 90_000, tueur: 1, victime: 6 }),
      evenement({ t: 100_000, tueur: 6, victime: 1 }),
      evenement({ t: 110_000, type: "objectif", detail: "dragon", tueur: 1, assistants: [1] }),
    ],
  });

  it("compte les kills passés et donne la dernière mesure connue", () => {
    expect(bilanA(r, 1, 95_000)).toEqual({ kills: 1, morts: 0, assists: 0, or: 900, cs: 8 });
    expect(bilanA(r, 1, 10 * MIN)).toEqual({ kills: 1, morts: 1, assists: 0, or: 1500, cs: 17 });
  });

  it("n'invente pas de mesure", () => {
    expect(bilanA(r, 6, 10 * MIN)).toMatchObject({ or: null, cs: null });
    expect(bilanA(r, 1, 0)).toMatchObject({ or: null, cs: null });
  });
});

describe("moments clés", () => {
  const kill = (t: number, side: "blue" | "red", x = 7000, y = 7000) => evenement({ t, side, x, y, tueur: 1, victime: 6 });

  it("réunit un combat et l'objectif pris dans la foulée", () => {
    const r = replay({
      evenements: [
        kill(300_000, "blue"), kill(305_000, "red"), kill(309_000, "blue"),
        evenement({ t: 318_000, type: "objectif", detail: "dragon", side: "blue", x: 9800, y: 4400 }),
      ],
    });
    const [combat, ...autres] = moments(r);
    expect(autres).toEqual([]);
    expect(combat).toMatchObject({ de: 300_000, a: 318_000, titre: "Combat et dragon", side: "blue", kills: { blue: 2, red: 1 } });
  });

  it("sépare deux actions éloignées dans le temps ou sur la carte, et laisse les kills isolés de côté", () => {
    const r = replay({
      evenements: [
        kill(100_000, "red"),
        kill(200_000, "blue"),
        evenement({ t: 300_000, type: "objectif", detail: "herald", side: "red", x: 5000, y: 10400 }),
        evenement({ t: 303_000, type: "objectif", detail: "dragon", side: "blue", x: 9800, y: 4400 }),
      ],
    });
    expect(moments(r).map((m) => [m.titre, m.side])).toEqual([["Premier sang", "red"], ["Héraut", "red"], ["Dragon", "blue"]]);
  });

  it("accepte des événements sans lieu et une game sans événement", () => {
    expect(moments(replay())).toEqual([]);
    const [m] = moments(replay({ evenements: [evenement({ t: 100, type: "objectif", detail: "baron", side: "red" })] }));
    expect(m).toMatchObject({ titre: "Baron", centre: null });
  });
});

it("écarte les pions qui se recouvrent, même au même endroit", () => {
  const pions = ecarter([[100, 100], [100, 100], [104, 100], [400, 400]], 20);
  for (let i = 0; i < pions.length; i++)
    for (let j = 0; j < i; j++) expect(Math.hypot(pions[i]![0] - pions[j]![0], pions[i]![1] - pions[j]![1])).toBeGreaterThan(17);
  expect(pions[3]).toEqual([400, 400]);
});

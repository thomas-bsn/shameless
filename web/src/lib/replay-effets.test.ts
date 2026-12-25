import { classerPixels, TERRAIN } from "@/components/replay/relief";
import { type EvenementDeReplay, pisteDe, type Replay } from "@/lib/replay";
import { BATIMENTS, changementA, chutes, etatDuBatiment, serieDeKills, trainee } from "@/lib/replay-effets";

const evenement = (e: Partial<EvenementDeReplay>): EvenementDeReplay => ({
  t: 0, type: "kill", x: null, y: null, side: null, detail: null, tueur: null, victime: null, assistants: [], element: null, ...e,
});
const replay = (r: Partial<Replay>): Replay => ({
  gameId: 1, dureeMs: 1_200_000, trajetsEstimes: true, positions: [], mesures: [], evenements: [],
  joueurs: [{ joueur: 1, playerId: null, prenom: "Alix", championId: null, equipe: "A", side: "blue" }],
  ...r,
});

describe("bâtiments", () => {
  const tour = (e: Partial<EvenementDeReplay>) => evenement({ t: 500_000, type: "batiment", detail: "tour", side: "red", x: 981, y: 10441, ...e });
  const enTopBleu = BATIMENTS.findIndex((b) => b.type === "tour" && b.side === "blue" && b.y === 10441);

  it("commence avec onze tours, trois inhibiteurs et un Nexus par équipe", () => {
    const compte = (side: string, type: string) => BATIMENTS.filter((b) => b.side === side && b.type === type).length;
    for (const side of ["blue", "red"]) expect([compte(side, "tour"), compte(side, "inhibiteur"), compte(side, "nexus")]).toEqual([11, 3, 1]);
  });

  it("fait tomber la tour visée, et elle seule", () => {
    const tombees = chutes([tour({})]);
    expect(tombees.filter((l) => l.length > 0)).toHaveLength(1);
    expect(etatDuBatiment(BATIMENTS[enTopBleu]!, tombees[enTopBleu]!, 499_999)).toEqual({ debout: true, depuis: null });
    expect(etatDuBatiment(BATIMENTS[enTopBleu]!, tombees[enTopBleu]!, 501_000)).toEqual({ debout: false, depuis: 1000 });
  });

  it("ignore un bâtiment sans lieu ou inconnu", () => {
    expect(chutes([tour({ x: null, y: null }), tour({ x: 7000, y: 7000 })]).flat()).toEqual([]);
  });

  it("relève un inhibiteur cinq minutes après sa chute", () => {
    const i = BATIMENTS.findIndex((b) => b.type === "inhibiteur" && b.side === "red");
    const b = BATIMENTS[i]!;
    const liste = chutes([evenement({ t: 600_000, type: "batiment", detail: "inhibiteur", side: "blue", x: b.x, y: b.y })])[i]!;
    expect(etatDuBatiment(b, liste, 899_000).debout).toBe(false);
    expect(etatDuBatiment(b, liste, 901_000)).toEqual({ debout: true, depuis: 1000 });
  });
});

it("compte une série de kills du même joueur, à dix secondes d'écart au plus", () => {
  const liste = [
    evenement({ t: 1000, tueur: 1 }), evenement({ t: 6000, tueur: 2 }), evenement({ t: 9000, tueur: 1 }),
    evenement({ t: 18_000, tueur: 1 }), evenement({ t: 40_000, tueur: 1 }), evenement({ t: 41_000 }),
  ];
  expect(liste.map((_, i) => serieDeKills(liste, i))).toEqual([1, 1, 2, 3, 1, 0]);
});

describe("traînée", () => {
  it("suit le chemin parcouru, du plus ancien au plus récent", () => {
    const piste = pisteDe(replay({ positions: [{ t: 300_000, joueur: 1, x: 5000, y: 5000 }, { t: 360_000, joueur: 1, x: 9000, y: 5000 }] }), 1);
    const points = trainee(piste, 330_000, 10_000);
    expect(points.length).toBeGreaterThan(5);
    expect(points[0]!.x).toBeLessThan(points.at(-1)!.x);
  });

  it("ne traverse ni une mort ni un retour base", () => {
    const base = pisteDe(replay({ positions: [{ t: 300_000, joueur: 1, x: 12_000, y: 2000 }, { t: 360_000, joueur: 1, x: 500, y: 500 }] }), 1);
    for (const p of trainee(base, 332_000, 10_000)) expect(p.x).toBeLessThan(1000);
    const mort = pisteDe(replay({ positions: [{ t: 300_000, joueur: 1, x: 7000, y: 7000 }], evenements: [evenement({ t: 305_000, victime: 1, x: 7100, y: 7000 })] }), 1);
    expect(trainee(mort, 306_000, 10_000)).toEqual([]);
    expect(changementA(mort, 306_000)).toEqual({ type: "mort", depuis: 1000 });
    expect(changementA(mort, 400_000)?.type).toBe("retour");
    expect(changementA(mort, 301_000)).toBeNull();
  });
});

it("lit le terrain dans l'image : vide autour, murs dedans, rivière et bases", () => {
  const N = [0, 0, 0], S = [145, 152, 110], R = [16, 120, 155], B = [105, 145, 150];
  const image = [
    N, N, N, N, N,
    N, S, S, S, N,
    N, S, N, R, N,
    N, B, S, S, N,
    N, N, N, N, N,
  ].flatMap((p) => [...p, 255]);
  const t = classerPixels(new Uint8ClampedArray(image), 5);
  expect([t[0], t[6], t[12], t[13], t[16]]).toEqual([TERRAIN.vide, TERRAIN.sol, TERRAIN.mur, TERRAIN.riviere, TERRAIN.base]);
});

import { type Action, actionsDe, planDeRegie, poidsDe, regieA } from "@/lib/regie";
import type { EvenementDeReplay } from "@/lib/replay";

const S = 1000;
const evenement = (e: Partial<EvenementDeReplay>): EvenementDeReplay => ({
  t: 0, type: "kill", x: 7000, y: 7000, side: "blue", detail: null, tueur: 1, victime: 6, assistants: [], element: null, ...e,
});
/** Une action de `kills` kills, un toutes les deux secondes. */
const combat = (de: number, kills: number, x = 7000, y = 7000) => Array.from({ length: kills }, (_, i) => evenement({ t: (de + 2 * i) * S, x, y }));
const plan = (...evenements: EvenementDeReplay[][]) => {
  const actions = actionsDe(evenements.flat().sort((a, b) => a.t - b.t));
  return { actions, plan: planDeRegie(actions) };
};
const suite = (r: ReturnType<typeof plan>) => r.plan.map((p) => p.action.evenements.length);
const LOIN = [1500, 13_000] as const;

it("pèse les kills et les objectifs, le Baron plus que le dragon", () => {
  const poids = (e: Partial<EvenementDeReplay>) => poidsDe({ evenements: [evenement({ type: "objectif", ...e })] } as Action);
  expect(poids({ detail: "baron" })).toBeGreaterThan(poids({ type: "batiment", detail: "inhibiteur" }));
  expect(poids({ type: "batiment", detail: "inhibiteur" })).toBeGreaterThan(poids({ detail: "dragon" }));
  expect(poids({ detail: "dragon" })).toBeGreaterThan(poids({ type: "batiment", detail: "tour" }));
});

it("reste sur le gros combat quand un petit commence pendant", () => {
  const r = plan(combat(300, 8), combat(306, 3, ...LOIN));
  expect(suite(r)).toEqual([8]);
  const { principale, autres } = regieA(r.plan, r.actions, 308 * S);
  expect(principale!.evenements).toHaveLength(8);
  expect(autres.map((a) => a.evenements.length)).toEqual([3]);
});

it("quitte un petit combat pour un bien plus gros, une seule fois", () => {
  const r = plan(combat(300, 4), combat(305, 9, ...LOIN));
  expect(suite(r)).toEqual([4, 9]);
  expect(r.plan[1]!.de).toBeLessThanOrEqual(305 * S);
});

it("à poids proche, finit le premier avant d'aller au second", () => {
  const r = plan(combat(300, 4), combat(304, 5, ...LOIN));
  expect(suite(r)).toEqual([4, 5]);
  expect(r.plan[1]!.de).toBeGreaterThanOrEqual(306 * S);
  expect(r.plan[1]!.de).toBeLessThan(310 * S);
});

it("ne montre jamais un plan de moins de quatre secondes de jeu, ni deux à la fois", () => {
  const r = plan(combat(300, 4), combat(301, 9, ...LOIN), combat(303, 5, 13_000, 2000), combat(322, 3), combat(326, 3, ...LOIN));
  r.plan.forEach((p, i) => {
    expect(p.a - p.de).toBeGreaterThanOrEqual(4 * S);
    if (i > 0) expect(p.de).toBeGreaterThanOrEqual(r.plan[i - 1]!.a);
  });
});

it("met en vignette une action trop petite pour la caméra", () => {
  const tour = evenement({ t: 303 * S, type: "batiment", detail: "tour", x: LOIN[0], y: LOIN[1] });
  const r = plan(combat(300, 4), [tour]);
  expect(suite(r)).toEqual([4]);
  expect(regieA(r.plan, r.actions, 304 * S).autres.map((a) => a.titre)).toEqual(["Tourelle"]);
  expect(regieA(r.plan, r.actions, 290 * S).autres).toEqual([]);
});

it("suit l'action choisie à la main jusqu'à sa fin", () => {
  const r = plan(combat(300, 8), combat(306, 3, ...LOIN));
  const petite = r.actions.find((a) => a.evenements.length === 3)!;
  expect(regieA(r.plan, r.actions, 308 * S, petite)).toMatchObject({ principale: petite });
  expect(regieA(r.plan, r.actions, 400 * S, petite).principale).toBeNull();
});

it("accepte une game sans action", () => {
  expect(regieA(planDeRegie(actionsDe([])), [], 0)).toEqual({ principale: null, autres: [] });
});

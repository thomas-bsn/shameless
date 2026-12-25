import { hauteurSurLeTrace, plafondRond, regrouper } from "@/lib/courbes";

describe("plafondRond", () => {
  it.each([[1, 1], [1.3, 1.5], [7, 8], [1849, 2000], [2100, 3000], [9900, 10000]])("%d monte à %d", (v, attendu) => {
    expect(plafondRond(v)).toBeCloseTo(attendu);
  });
});

describe("hauteurSurLeTrace", () => {
  it("passe par chaque point, reste entre ses voisins et ne sort pas du tracé", () => {
    const points: [number, number][] = [[0, 100], [10, 40], [20, 60]];
    expect(points.map(([x]) => hauteurSurLeTrace(points, x))).toEqual([100, 40, 60]);
    expect(hauteurSurLeTrace(points, 5)).toBeGreaterThan(40);
    expect(hauteurSurLeTrace(points, 5)).toBeLessThan(100);
    expect([hauteurSurLeTrace(points, -5), hauteurSurLeTrace(points, 50)]).toEqual([100, 60]);
  });
});

describe("regrouper", () => {
  it("ouvre une seconde rangée, puis regroupe ce qui ne tient plus", () => {
    expect(regrouper([0, 10, 15, 20, 30, 100], 24)).toEqual([
      { rangee: 0, indices: [0] },
      { rangee: 1, indices: [1, 2, 3] },
      { rangee: 0, indices: [4] },
      { rangee: 0, indices: [5] },
    ]);
    expect(regrouper([], 24)).toEqual([]);
  });
});

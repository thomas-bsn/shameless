import { hauteurSurLeTrace, plafondRond, ranger } from "@/lib/courbes";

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

describe("ranger", () => {
  it("n'ouvre une rangée que si deux repères se toucheraient", () => {
    expect(ranger([0, 10, 30, 35, 100], 24)).toEqual([0, 1, 0, 1, 0]);
    expect(ranger([], 24)).toEqual([]);
  });
});

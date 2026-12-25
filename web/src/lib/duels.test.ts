import { STATS_VIDES } from "@/test/fixtures";
import { departager, perdantDuDuel } from "@/lib/duels";

const stats = (s: Partial<typeof STATS_VIDES>) => ({ ...STATS_VIDES, ...s });

describe("departager", () => {
  it("compare le K/D/A par son ratio et compte les mesures gagnées par chacun", () => {
    const d = departager(
      stats({ kills: 4, deaths: 1, assists: 4, damageToChampions: 10000, goldEarned: 9000 }),
      stats({ kills: 10, deaths: 10, assists: 5, damageToChampions: 20000, goldEarned: 9000 }),
    );
    expect(d.mesures.map((m) => m.id)).toEqual(["kda", "degats", "or"]);
    expect(d.mesures[0]).toMatchObject({ a: { valeur: 8, texte: "4/1/4" }, b: { valeur: 1.5, texte: "10/10/5" } });
    // L'égalité d'or ne va à personne.
    expect([d.gagneesParA, d.gagneesParB]).toEqual([1, 1]);
  });

  it("ne fait gagner personne quand un seul a la mesure, et ne montre rien sans stats", () => {
    const d = departager(stats({ visionScore: 30 }), null);
    expect(d.mesures).toEqual([{ id: "vision", nom: "Vision", a: { valeur: 30, texte: "30" }, b: { valeur: null, texte: "–" } }]);
    expect([d.gagneesParA, d.gagneesParB]).toEqual([0, 0]);
    expect(departager(null, null).mesures).toEqual([]);
  });
});

describe("perdantDuDuel", () => {
  const joueur = (note: number | null, goldEarned: number) => ({ performance: note == null ? null : { note }, stats: stats({ goldEarned }) });

  it("ne désigne un perdant que s'il perd la note et les mesures", () => {
    expect(perdantDuDuel(joueur(40, 8000), joueur(70, 9000))).toBe("a");
    expect(perdantDuDuel(joueur(70, 9000), joueur(40, 8000))).toBe("b");
    // La note dit l'un, les mesures disent l'autre.
    expect(perdantDuDuel(joueur(69, 8000), joueur(68, 9000))).toBeNull();
    expect(perdantDuDuel(joueur(70, 9000), joueur(40, 9000))).toBeNull();
    expect(perdantDuDuel(joueur(null, 8000), joueur(70, 9000))).toBeNull();
  });
});

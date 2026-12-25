import type { Schemas } from "@/api/client";
import { csTotal, millierLabel, ratioKda, statLabel } from "@/lib/game";

type Stats = Schemas["StatsDuParticipant"];

export type MesureDeDuel = "kda" | "degats" | "or" | "cs" | "objectifs" | "vision";

/** Ce qui départage deux joueurs du même rôle. Le K/D/A se compare par son ratio. */
const MESURES: { id: MesureDeDuel; nom: string; lire: (s: Stats) => number | null; ecrire: (s: Stats) => string }[] = [
  { id: "kda", nom: "K/D/A", lire: ratioKda, ecrire: (s) => [s.kills, s.deaths, s.assists].map(statLabel).join("/") },
  { id: "degats", nom: "Dégâts", lire: (s) => s.damageToChampions, ecrire: (s) => millierLabel(s.damageToChampions) },
  { id: "or", nom: "Or", lire: (s) => s.goldEarned, ecrire: (s) => millierLabel(s.goldEarned) },
  { id: "cs", nom: "CS", lire: csTotal, ecrire: (s) => statLabel(csTotal(s)) },
  { id: "objectifs", nom: "Dégâts aux objectifs", lire: (s) => s.damageToObjectives, ecrire: (s) => millierLabel(s.damageToObjectives) },
  { id: "vision", nom: "Vision", lire: (s) => s.visionScore, ecrire: (s) => statLabel(s.visionScore) },
];

/** Les mesures d'un duel et le nombre que chacun gagne. Une mesure inconnue des deux n'est pas montrée ; inconnue d'un seul, elle ne se gagne pas. */
export function departager(a: Stats | null, b: Stats | null) {
  const mesures = MESURES.map(({ id, nom, lire, ecrire }) => {
    const cote = (s: Stats | null) => ({ valeur: (s && lire(s)) ?? null, texte: s ? ecrire(s) : "–" });
    return { id, nom, a: cote(a), b: cote(b) };
  }).filter((m) => m.a.valeur != null || m.b.valeur != null);
  const gagnees = (moi: "a" | "b", lui: "a" | "b") =>
    mesures.filter((m) => m[moi].valeur != null && m[lui].valeur != null && m[moi].valeur! > m[lui].valeur!).length;
  return { mesures, gagneesParA: gagnees("a", "b"), gagneesParB: gagnees("b", "a") };
}

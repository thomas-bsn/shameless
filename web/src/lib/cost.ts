/** Tiers de cost du plus haut au plus bas (CONTEXT.md : cost de 1 à 6, tiers D à SS). */
export const COST_TIERS = ["SS", "S", "A", "B", "C", "D"] as const;

export type CostTier = (typeof COST_TIERS)[number];

/** Le cost au dixième, seulement pour trouver le tier. Passe par des entiers : 1.45 donne 1.5. */
const auDixieme = (cost: number) => Math.round(Math.round(cost * 100) / 10) / 10;

/** Un cost, comme il s'affiche partout : au centième, à la française (« 4,75 »). */
export const costText = (cost: number) => (Math.round(cost * 100) / 100).toFixed(2).replace(".", ",");

/** Un cost en points (« 2,50 pts »). */
export const points = (cost: number) => `${costText(cost)} pts`;

/** Le tier d'un cost, comme ReglesDuCost.TierDuCost : il commence à x,45, donc 2,45 est en B ; sans cost, le Joueur est en D. */
export function costTier(cost: number): CostTier {
  const rounded = Math.min(6, Math.max(1, Math.round(auDixieme(cost))));
  return COST_TIERS[6 - rounded]!;
}

/** Les tiers non vides, du SS au D ; dans un tier, le plus gros cost d'abord. */
export function groupByCostTier<P extends { prenom: string; currentCost: number }>(players: P[]) {
  const sorted = [...players].sort(
    (a, b) => b.currentCost - a.currentCost || a.prenom.localeCompare(b.prenom, "fr"),
  );
  return COST_TIERS.map((tier) => ({ tier, players: sorted.filter((p) => costTier(p.currentCost) === tier) })).filter(
    (group) => group.players.length > 0,
  );
}

/** Ce qui manque pour le tier au-dessus, au centième (« 0,70 pt pour SS ») ; null en SS. Un tier commence à x,45. */
export function tierSuivant(cost: number) {
  const rang = COST_TIERS.indexOf(costTier(cost));
  if (rang === 0) return null;
  const seuil = COST_TIERS.length - rang + 0.45;
  return { tier: COST_TIERS[rang - 1]!, manque: `${costText(seuil - cost)} pt` };
}

/**
 * L'évolution du cost depuis le mois précédent, prête à afficher ; null quand l'API ne la connaît
 * pas (aucun mois précédent) ou qu'elle est nulle une fois arrondie au centième.
 */
export function evolutionDuCost(evolution: number | null) {
  const arrondie = Math.round((evolution ?? 0) * 100) / 100;
  if (arrondie === 0) return null;
  const sens = arrondie > 0 ? "hausse" : "baisse";
  const valeur = costText(Math.abs(arrondie));
  const [fleche, signe] = sens === "hausse" ? ["▲", "+"] : ["▼", "-"];
  return { sens, texte: `${fleche} ${valeur}`, label: `Évolution du cost : ${signe}${valeur}` } as const;
}

/** Un gain signé, au centième : une fois le cost stable, une game ne vaut que quelques centièmes (« +0,23 pt »). */
export function gainText(gain: number): string {
  const valeur = Math.abs(gain).toFixed(2).replace(".", ",");
  return gain === 0 ? "0 pt" : `${gain > 0 ? "+" : "−"}${valeur} pt`;
}

/** Les points gagnés ou perdus sur plusieurs games ; null si aucune n'a fait bouger le cost. */
export function gainTotal(games: { cost?: { gain: number } | null }[]): number | null {
  const gains = games.flatMap((g) => (g.cost ? [g.cost.gain] : []));
  return gains.length ? Math.round(gains.reduce((a, b) => a + b, 0) * 100) / 100 : null;
}

export const sensDuGain = (gain: number) => (gain > 0 ? "hausse" : gain < 0 ? "baisse" : "stable");

/** Le changement de tier dû à une game ; null si elle laisse le Joueur dans le même. */
export function changementDeTier({ costAvant, costApres }: { costAvant: number; costApres: number }) {
  const [avant, apres] = [costTier(costAvant), costTier(costApres)];
  return avant === apres ? null : { avant, apres, monte: costApres > costAvant };
}

/** Le bonus de série appliqué à un gain (« ×1,25 ») ; null sans bonus. */
export const bonusText = ({ multiplicateur }: { multiplicateur: number }) =>
  multiplicateur > 1 ? `×${String(multiplicateur).replace(".", ",")}` : null;

/** La série d'une game (« 3 victoires d'affilée »). */
export const serieText = (serie: number, victoire: boolean) => `${serie} ${victoire ? "victoires" : "défaites"} d'affilée`;

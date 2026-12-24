import type { CostTier } from "./cost";
import type { SoloQTier } from "./ranks";

/** Couleurs des tiers SoloQ, reprises de l'ancien front (classes Tailwind, pas de style inline). */
export const soloQTierClasses: Record<SoloQTier, string> = {
  CHALLENGER: "text-yellow-300 border-yellow-300/30 bg-yellow-300/10",
  GRANDMASTER: "text-red-400 border-red-400/30 bg-red-400/10",
  MASTER: "text-purple-400 border-purple-400/30 bg-purple-400/10",
  DIAMOND: "text-sky-400 border-sky-400/30 bg-sky-400/10",
  EMERALD: "text-emerald-400 border-emerald-400/30 bg-emerald-400/10",
  PLATINUM: "text-teal-300 border-teal-300/30 bg-teal-300/10",
  GOLD: "text-amber-400 border-amber-400/30 bg-amber-400/10",
  SILVER: "text-slate-300 border-slate-300/30 bg-slate-300/10",
  BRONZE: "text-orange-700 border-orange-700/30 bg-orange-700/10",
  IRON: "text-zinc-500 border-zinc-500/30 bg-zinc-500/10",
  UNRANKED: "text-muted-foreground border-border bg-muted/30",
};

export const costTierClasses: Record<CostTier, string> = {
  SS: "text-rouge border-rouge/30 bg-rouge/10",
  S: "text-or border-or/30 bg-or/10",
  A: "text-vert border-vert/30 bg-vert/10",
  B: "text-bleu border-bleu/30 bg-bleu/10",
  C: "text-tierc border-tierc/30 bg-tierc/10",
  D: "text-tierd border-tierd/30 bg-tierd/10",
};

/** La couleur de la lettre d'un tier de cost. */
export const costTierTexte: Record<CostTier, string> = { SS: "text-rouge", S: "text-or", A: "text-vert", B: "text-bleu", C: "text-tierc", D: "text-tierd" };

/** Le fond plein d'un tier de cost, pour une marche. */
export const costTierFond: Record<CostTier, string> = { SS: "bg-rouge", S: "bg-or", A: "bg-vert", B: "bg-bleu", C: "bg-tierc", D: "bg-tierd" };

/** Couleur du texte d'un Side : blue ou red (historique, Série, Draft de champions). */
export function sideTextClass(side: string): string {
  return side === "red" ? "text-rouge" : "text-bleu";
}

/** Couleur de la bordure d'un Side, assortie à son texte. */
export function sideBorderClass(side: string): string {
  return side === "red" ? "border-rouge" : "border-bleu";
}

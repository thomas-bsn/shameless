import { nomDuDetail } from "@/lib/objectifs";
import { type EvenementDeReplay, groupesDe, type Moment, momentDe, moments } from "@/lib/replay";

/** On arrive un peu avant l'action, et on reste un peu après. */
export const AVANT = 10_000;
export const APRES = 6000;

/** Une action de la game. Les moments clés ont droit à la caméra, les autres seulement à la vignette. */
export interface Action extends Moment {
  cle: boolean;
}

/** Un plan de caméra : quelle action, de quand à quand. Deux plans ne se chevauchent jamais. */
interface Plan {
  de: number;
  a: number;
  action: Action;
}

const POIDS_DES_PRISES: Partial<Record<string, number>> = { baron: 6, atakhan: 5, inhibiteur: 4, dragon: 3, herald: 2, tour: 1, grubs: 1 };

/** Ce que vaut une action pour la caméra : un point par kill, plus ses objectifs. */
export const poidsDe = ({ evenements }: Pick<Action, "evenements">) =>
  evenements.reduce((somme, e) => somme + (e.type === "kill" ? 1 : (POIDS_DES_PRISES[e.detail ?? ""] ?? 1)), 0);

/** Toutes les actions, des moments clés au kill isolé. */
export function actionsDe(evenements: EvenementDeReplay[]): Action[] {
  const cles = moments({ evenements });
  const petites = groupesDe(evenements)
    .filter((groupe) => !cles.some((m) => m.evenements[0] === groupe[0]))
    .map((groupe) => {
      const batiment = groupe.find((e) => e.type === "batiment");
      return momentDe(groupe, batiment ? nomDuDetail(batiment.detail) : groupe.length > 1 ? "Escarmouche" : "Kill", !batiment, batiment);
    });
  return [...cles.map((m) => ({ ...m, cle: true })), ...petites.map((m) => ({ ...m, cle: false }))].sort((a, b) => a.de - b.de);
}

/** Une action vaut qu'on coupe celle en cours si elle pèse nettement plus. */
const NETTEMENT_PLUS = 1.5;
/** On arrive juste avant l'action quand la caméra était prise ailleurs. */
const ELAN = 3000;
const REPOS = 1000;
/** Pas de plan plus court : la caméra ne fait pas d'aller-retour. */
const PLAN_MIN = 4000;

/**
 * Le plan de caméra de toute la game. La caméra reste sur l'action la plus importante, ne la quitte que pour une
 * nettement plus grosse, et finit la première quand deux se valent.
 */
export function planDeRegie(actions: Action[]): Plan[] {
  const cles = actions.filter((a) => a.cle);
  const instants = [...new Set(cles.flatMap((a) => [a.de - AVANT, a.de - ELAN, a.a + REPOS, a.a + APRES]))].sort((a, b) => a - b);
  const plans: Plan[] = [];
  for (const t of instants) {
    const dernier = plans.at(-1);
    const plan = dernier && t < dernier.a ? dernier : undefined;
    const courante = plan?.action;
    const poids = courante ? poidsDe(courante) : 0;
    const finie = !courante || t >= courante.a + REPOS;
    const candidates = cles.filter(
      (a) =>
        a !== courante &&
        t >= a.de - (courante ? ELAN : AVANT) &&
        a.a + REPOS > t &&
        a.a + APRES - t >= PLAN_MIN &&
        (finie || poidsDe(a) > poids * NETTEMENT_PLUS),
    );
    const choisie = candidates.sort((a, b) => poidsDe(b) - poidsDe(a) || a.de - b.de)[0];
    if (!choisie) continue;
    // Un plan à peine ouvert est remplacé, pas suivi d'un second mouvement.
    const aPeine = plan && t - plan.de < PLAN_MIN;
    if (aPeine) plans.pop();
    else if (plan) plan.a = t;
    plans.push({ de: aPeine ? plan.de : t, a: choisie.a + APRES, action: choisie });
  }
  return plans;
}

export interface Regie {
  principale: Action | null;
  autres: Action[];
}

/** Ce que montre la régie à l'instant t : l'action à la caméra, et celles qui se passent ailleurs, la plus grosse d'abord. */
export function regieA(plans: Plan[], actions: Action[], t: number, choisie: Action | null = null): Regie {
  const forcee = choisie && t >= choisie.de - AVANT && t <= choisie.a + APRES ? choisie : null;
  const principale = forcee ?? plans.find((p) => t >= p.de && t < p.a)?.action ?? null;
  if (!principale) return { principale, autres: [] };
  const autres = actions.filter((a) => a !== principale && t >= a.de - REPOS && t <= a.a + APRES).sort((a, b) => poidsDe(b) - poidsDe(a));
  return { principale, autres };
}

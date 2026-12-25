import { useEffect, useMemo, useState } from "react";
import { type Lecteur, useInstant } from "@/lib/lecteur-de-replay";
import type { Replay } from "@/lib/replay";
import { type Action, actionsDe, AVANT, planDeRegie, type Regie, regieA } from "@/lib/regie";

/** Le rythme hors action, et pendant une action : au ralenti, les effets se comptent encore à ce rythme-là. */
const RAPIDE = 40;
export const LENTE = 4;

/** La régie d'un replay : ce que montre la caméra, ce qui se passe ailleurs, et de quoi choisir soi-même. */
export function useRegie(replay: Replay, lecteur: Lecteur) {
  const [actions, plans] = useMemo(() => {
    const liste = actionsDe(replay.evenements);
    return [liste, planDeRegie(liste)] as const;
  }, [replay]);
  const cles = useMemo(() => actions.filter((a) => a.cle), [actions]);
  const [choisie, setChoisie] = useState<Action | null>(null);
  const a = useMemo(() => (t: number): Regie => regieA(plans, actions, t, choisie), [plans, actions, choisie]);

  // Le choix à la main vaut jusqu'à la fin de l'action : ensuite la caméra reprend son plan.
  useEffect(() => {
    if (!choisie) return;
    return lecteur.abonner(() => {
      if (a(lecteur.t).principale !== choisie) setChoisie(null);
    });
  }, [lecteur, a, choisie]);

  const numero = useInstant(lecteur, ({ t }) => actions.indexOf(a(t).principale!));
  const autre = useInstant(lecteur, ({ t }) => actions.indexOf(a(t).autres[0]!));
  const principale = actions[numero] ?? null;
  const dernier = useInstant(lecteur, ({ t }) => cles.findLastIndex((m) => m.de - AVANT <= t));
  return {
    a,
    cles,
    principale,
    autre: actions[autre] ?? null,
    rang: principale?.cle ? cles.indexOf(principale) : dernier,
    enCours: !!principale?.cle,
    /** Passe à une action qui se déroule en ce moment. */
    suivre: setChoisie,
    /** Va au début d'un moment clé. */
    choisir(i: number) {
      const action = cles[i];
      if (!action) return;
      lecteur.aller(action.de - AVANT);
      setChoisie(action);
    },
  };
}

/** Combien de temps après son dernier kill un combat passe au bilan. */
const APRES_LE_COUP = 1300;
/** Vrai quand un combat d'au moins trois kills est fini : son bilan est à l'image. */
export const auBilan = (action: Action | null, t: number) => {
  if (!action || action.kills.blue + action.kills.red < 3) return false;
  const coup = action.evenements.findLast((e) => e.type === "kill")!.t;
  return t >= Math.max(coup + APRES_LE_COUP, action.a + 600);
};
const cadence = (action: Action | null, t: number) => (!action ? RAPIDE : auBilan(action, t) ? 1.4 : LENTE);

/** Le rythme de la régie, jusqu'à ce qu'on choisisse soi-même une vitesse. */
export function useRythme(lecteur: Lecteur, a: (t: number) => Regie) {
  const [rythme, setRythme] = useState(true);
  useEffect(() => {
    if (!rythme) return;
    let voulue = lecteur.vitesse;
    const regler = () => {
      if (lecteur.vitesse !== voulue) return setRythme(false);
      voulue = cadence(a(lecteur.t).principale, lecteur.t);
      if (lecteur.vitesse !== voulue) lecteur.changerVitesse(voulue);
    };
    regler();
    return lecteur.abonner(regler);
  }, [lecteur, a, rythme]);
  return [rythme, setRythme] as const;
}

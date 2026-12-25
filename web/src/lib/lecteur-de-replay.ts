import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { reduireLesAnimations } from "@/lib/anime";
import { horloge } from "@/lib/courbes";
import { bilanA, pisteDe, placeA, type Replay, type Troncon } from "@/lib/replay";

export const VITESSES = [4, 10, 20, 40] as const;

/** Une image en retard (onglet revenu au premier plan) ne fait pas sauter la game. */
const IMAGE_MAX = 100;

/** L'horloge d'un replay, hors de React : à chaque image, elle prévient ceux qui dessinent. */
export function creerLecteur(dureeMs: number, vitesse: number) {
  const abonnes = new Set<() => void>();
  const prevenir = () => abonnes.forEach((f) => f());
  let image = 0;
  let avant: number | undefined;
  const avancer = (maintenant: number) => {
    lecteur.t = Math.min(dureeMs, lecteur.t + Math.min(IMAGE_MAX, maintenant - (avant ?? maintenant)) * lecteur.vitesse);
    avant = maintenant;
    if (lecteur.t >= dureeMs) lecteur.arreter();
    else image = requestAnimationFrame(avancer);
    prevenir();
  };
  const lecteur = {
    t: 0,
    dureeMs,
    vitesse,
    enLecture: false,
    abonner(f: () => void) {
      abonnes.add(f);
      return () => void abonnes.delete(f);
    },
    aller(t: number) {
      lecteur.t = Math.max(0, Math.min(dureeMs, t));
      prevenir();
    },
    lire() {
      if (lecteur.enLecture) return;
      if (lecteur.t >= dureeMs) lecteur.t = 0;
      lecteur.enLecture = true;
      avant = undefined;
      image = requestAnimationFrame(avancer);
      prevenir();
    },
    arreter() {
      cancelAnimationFrame(image);
      lecteur.enLecture = false;
      prevenir();
    },
    changerVitesse(v: number) {
      lecteur.vitesse = v;
      prevenir();
    },
  };
  return lecteur;
}
export type Lecteur = ReturnType<typeof creerLecteur>;

/**
 * Le lecteur d'un replay. Ceux qui dessinent s'y abonnent dans un useLayoutEffect : ils sont ainsi désabonnés avant son arrêt.
 * Il démarre seul sauf animations réduites, s'arrête onglet caché, et obéit au clavier.
 */
export function useLecteur(replay: Replay, vitesse: number = 20): Lecteur {
  const [lecteur] = useState(() => creerLecteur(replay.dureeMs, vitesse));
  useEffect(() => {
    if (!reduireLesAnimations()) lecteur.lire();
    let reprendre = false;
    const surVisibilite = () => {
      if (document.hidden) {
        reprendre = lecteur.enLecture;
        lecteur.arreter();
      } else if (reprendre) lecteur.lire();
    };
    const surTouche = (e: KeyboardEvent) => {
      const cible = e.target instanceof Element ? e.target : null;
      if (e.altKey || e.ctrlKey || e.metaKey || cible?.closest("input:not([type=range]), textarea, select")) return;
      if (e.key === " " && !cible?.closest("button, a")) {
        if (lecteur.enLecture) lecteur.arreter();
        else lecteur.lire();
      } else if (e.key === "ArrowLeft") lecteur.aller(lecteur.t - 10_000);
      else if (e.key === "ArrowRight") lecteur.aller(lecteur.t + 10_000);
      else return;
      e.preventDefault();
    };
    document.addEventListener("visibilitychange", surVisibilite);
    window.addEventListener("keydown", surTouche);
    return () => {
      document.removeEventListener("visibilitychange", surVisibilite);
      window.removeEventListener("keydown", surTouche);
      lecteur.arreter();
    };
  }, [lecteur]);
  return lecteur;
}

/** Une valeur simple lue dans le lecteur : le composant ne se redessine que quand elle change. */
export function useInstant<T extends string | number | boolean | null>(lecteur: Lecteur, lire: (l: Lecteur) => T): T {
  return useSyncExternalStore(lecteur.abonner, () => lire(lecteur));
}

export const heure = (ms: number) => horloge(Math.floor(ms / 1000));

export const usePistes = (replay: Replay) => useMemo(() => replay.joueurs.map((j) => pisteDe(replay, j.joueur)), [replay]);

/** Le bilan d'un joueur à l'instant lu : ne change qu'à un kill ou à un relevé. */
export function useBilan(replay: Replay, joueur: number, lecteur: Lecteur): ReturnType<typeof bilanA> {
  return JSON.parse(useInstant(lecteur, ({ t }) => JSON.stringify(bilanA(replay, joueur, t))));
}

/** Les secondes de jeu avant sa réapparition ; 0 s'il est en vie. */
export function useAttente(piste: Troncon[], lecteur: Lecteur): number {
  return useInstant(lecteur, ({ t }) => Math.ceil(((placeA(piste, t)?.retourA ?? t) - t) / 1000));
}

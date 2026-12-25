import { useSyncExternalStore } from "react";

const DEFAUT = { jour: false, equipes: true, stats: true, frise: true, annonces: true, trainees: true, teleportations: true, noms: false, buissons: true, vignette: true, carteSeule: false };
export type Affichage = typeof DEFAUT;

const STORAGE_KEY = "shameless-affichage-du-replay";
const listeners = new Set<() => void>();

function lire(): Affichage {
  try {
    const garde = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Record<string, unknown>> | null;
    return Object.fromEntries(Object.entries(DEFAUT).map(([cle, defaut]) => [cle, typeof garde?.[cle] === "boolean" ? garde[cle] : defaut])) as Affichage;
  } catch {
    return DEFAUT;
  }
}

let actuel = lire();

export function changerAffichage(choix: Partial<Affichage>): void {
  actuel = { ...actuel, ...choix };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(actuel));
  } catch {
    // Le navigateur refuse le stockage : le choix tient jusqu'au rechargement.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Ce qu'on montre dans le replay, gardé dans le navigateur. */
export const useAffichage = () => useSyncExternalStore(subscribe, () => actuel);

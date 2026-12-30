import { useEffect, useRef } from "react";
import { reduireLesAnimations } from "@/lib/anime";

/** À l'ouverture d'un onglet qui remplit l'écran, l'amène sous la barre d'onglets : il serait sinon caché sous le grand en-tête. */
export function useAmenerEnHaut<T extends HTMLElement>() {
  const haut = useRef<T>(null);
  // Entre accolades : selon le navigateur, scrollIntoView renvoie une promesse, que React prendrait pour un nettoyage.
  useEffect(() => {
    void haut.current?.scrollIntoView?.({ behavior: reduireLesAnimations() ? "auto" : "smooth" });
  }, []);
  return haut;
}

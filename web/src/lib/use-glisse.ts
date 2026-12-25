import { useEffect, useRef, useState } from "react";
import { reduireLesAnimations } from "@/lib/anime";

/**
 * Des nombres qui rejoignent leur nouvelle valeur en douceur : une note qui monte, une courbe qui se déforme.
 * « depuis » est la valeur de départ à l'entrée ; sans elle, l'entrée est immédiate. Une liste qui change de longueur
 * saute à l'arrivée, comme tout le reste quand le système demande de réduire les animations.
 */
export function useGlisse(cible: number[], { duree = 600, depuis, attente = 0 }: { duree?: number; depuis?: number; attente?: number } = {}): number[] {
  const fixe = reduireLesAnimations();
  const cle = cible.join();
  const [vus, setVus] = useState(() => (depuis == null ? cible : cible.map(() => depuis)));
  const derniers = useRef(vus);

  useEffect(() => {
    const arrivee = cle === "" ? [] : cle.split(",").map(Number);
    const depart = derniers.current;
    const poser = (v: number[]) => {
      derniers.current = v;
      setVus(v);
    };
    const saute = fixe || depart.length !== arrivee.length || arrivee.every((v, i) => v === depart[i]);
    let debut: number | null = null;
    let id = requestAnimationFrame(function pas(t) {
      debut ??= t + attente;
      const p = saute ? 1 : Math.min(1, Math.max(0, (t - debut) / duree));
      const doux = 1 - (1 - p) ** 3;
      poser(p === 1 ? arrivee : arrivee.map((v, i) => depart[i]! + (v - depart[i]!) * doux));
      if (p < 1) id = requestAnimationFrame(pas);
    });
    return () => cancelAnimationFrame(id);
  }, [cle, duree, attente, fixe]);

  return fixe || vus.length !== cible.length ? cible : vus;
}

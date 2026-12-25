export const calme = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Appelle `dessiner` à chaque image ; le navigateur s'arrête seul quand l'onglet est caché. Renvoie l'arrêt. */
export function boucle(dessiner: (t: number, dt: number) => void) {
  let image = 0;
  let avant = 0;
  const tour = (t: number) => {
    const dt = Math.min(50, t - avant || 16);
    avant = t;
    dessiner(t, dt);
    image = requestAnimationFrame(tour);
  };
  image = requestAnimationFrame(tour);
  return () => cancelAnimationFrame(image);
}

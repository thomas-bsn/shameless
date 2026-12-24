import { flushSync } from "react-dom";

/** Vrai quand le système demande de réduire les animations. */
export const reduireLesAnimations = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Une mise à jour animée par le navigateur (View Transitions), immédiate s'il ne sait pas faire ou si on n'en veut pas. */
export function anime(maj: () => void) {
  if (!document.startViewTransition || reduireLesAnimations()) return maj();
  document.startViewTransition(() => flushSync(maj));
}

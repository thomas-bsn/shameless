import { useEffect, useState } from "react";

/** La largeur de la fenêtre, suivie quand elle change. */
export function useLargeur(): number {
  const [largeur, setLargeur] = useState(window.innerWidth);
  useEffect(() => {
    const lire = () => setLargeur(window.innerWidth);
    window.addEventListener("resize", lire);
    return () => window.removeEventListener("resize", lire);
  }, []);
  return largeur;
}

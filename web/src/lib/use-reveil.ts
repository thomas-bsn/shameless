import { useEffect, useState } from "react";
import { type Lecteur, useInstant } from "@/lib/lecteur-de-replay";

/** Vrai tant que la souris bouge, que la lecture est arrêtée, ou peu après. */
export function useReveil(lecteur: Lecteur) {
  const [eveille, setEveille] = useState(true);
  const enLecture = useInstant(lecteur, (l) => l.enLecture);
  const [coup, setCoup] = useState(0);
  useEffect(() => {
    const minuterie = setTimeout(() => setEveille(false), 2500);
    return () => clearTimeout(minuterie);
  }, [coup, enLecture]);
  const reveiller = () => {
    setEveille(true);
    setCoup((n) => n + 1);
  };
  return [eveille || !enLecture, reveiller] as const;
}

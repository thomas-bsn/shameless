import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import type { PropsDeCarte3D } from "@/components/replay/carte-3d";
import { type Cadrage, CarteReplay } from "@/components/replay/carte-replay";
import { cn } from "@/lib/utils";

/** Prend la place de la carte 3D quand son code n'a pas pu être téléchargé. */
function CarteIntrouvable({ onEchec }: PropsDeCarte3D) {
  useEffect(onEchec, [onEchec]);
  return null;
}

// La bibliothèque 3D n'est téléchargée que si un replay s'ouvre.
const Carte3D = lazy((): Promise<{ default: (props: PropsDeCarte3D) => ReactNode }> => import("@/components/replay/carte-3d").catch(() => ({ default: CarteIntrouvable })));

/** La carte 3D, ou la carte 2D si l'appareil ne sait pas faire. */
export function CarteEnRelief({ cadrageDeRepli, ...props }: Omit<PropsDeCarte3D, "onEchec"> & { cadrageDeRepli?: Cadrage }) {
  const [repli, setRepli] = useState(false);
  if (repli) {
    return (
      <div className={cn("relative overflow-hidden rounded-lg bg-black", props.className)}>
        <CarteReplay replay={props.replay} lecteur={props.lecteur} repere={props.repere} cadrage={cadrageDeRepli} className="mx-auto h-full max-w-full" />
        {props.children}
        <p className="absolute bottom-2 left-3 text-xs text-doux">Carte à plat : la 3D n'est pas disponible sur cet appareil.</p>
      </div>
    );
  }
  return (
    <Suspense fallback={<div className={cn("rounded-lg bg-black", props.className)} />}>
      <Carte3D {...props} onEchec={() => setRepli(true)} />
    </Suspense>
  );
}

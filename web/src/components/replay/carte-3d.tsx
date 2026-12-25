import { MinusIcon, PlusIcon, RotateCcwIcon, RotateCwIcon, VideoIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReglagesVifs } from "@/components/replay/faille-3d";
import { creerScene, type Scene3D, type Vue } from "@/components/replay/scene-3d";
import { Button } from "@/components/ui/button";
import { type Lecteur, usePistes } from "@/lib/lecteur-de-replay";
import type { Regie } from "@/lib/regie";
import type { Replay } from "@/lib/replay";
import type { Saut } from "@/lib/sauts";
import { cn } from "@/lib/utils";

/** Où la caméra devrait être à l'instant t ; null pour la vue de départ. Quand `coupe` change, elle y saute au lieu de voyager. */
export type Conduite = (t: number, depart: Vue) => (Partial<Vue> & { coupe?: number }) | null;

export interface PropsDeCarte3D {
  replay: Replay;
  lecteur: Lecteur;
  repere?: number | null;
  /** La caméra suit cette conduite tant que personne ne la prend en main. */
  conduite?: Conduite;
  /** Le nom du bouton qui rend la caméra à la conduite. */
  rendre: string;
  /** Ce qui se règle sans reconstruire la carte. */
  reglages?: ReglagesVifs;
  regie?: (t: number) => Regie;
  /** Les sauts à animer. Un nouveau tableau reconstruit la scène. */
  sauts: Saut[][];
  /** Où poser les boutons de la caméra, si le coin est pris. */
  placeDesBoutons?: string;
  onEchec: () => void;
  className?: string;
  children?: ReactNode;
}

/** La Faille en 3D et ses commandes. Les couches passées en enfants se posent dessus. */
export default function Carte3D({ replay, lecteur, repere = null, conduite, rendre, reglages, regie, sauts, placeDesBoutons, onEchec, className, children }: PropsDeCarte3D) {
  const boite = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene3D | null>(null);
  const [enMain, setEnMain] = useState(false);
  const pistes = usePistes(replay);

  // Ces fonctions changent à chaque rendu, la scène ne doit pas être reconstruite pour autant.
  const surEchec = useRef(onEchec);
  const regieVive = useRef(regie);
  useLayoutEffect(() => {
    surEchec.current = onEchec;
    regieVive.current = regie;
  });

  useEffect(() => {
    let annule = false;
    let creee: Scene3D | undefined;
    creerScene({
      conteneur: boite.current!,
      replay,
      pistes,
      lecteur,
      regie: (t) => regieVive.current?.(t) ?? { principale: null, autres: [] },
      sauts,
      surPriseEnMain: () => setEnMain(true),
      surPerte: () => surEchec.current(),
      annule: () => annule,
    }).then(
      (s) => {
        if (!s) return;
        if (annule) return s.detruire();
        creee = s;
        setScene(s);
      },
      () => !annule && surEchec.current(),
    );
    return () => {
      annule = true;
      creee?.detruire();
      setScene(null);
    };
  }, [replay, pistes, lecteur, sauts]);

  useEffect(() => scene?.reperer(repere), [scene, repere]);
  useEffect(() => void (reglages && scene?.regler(reglages)), [scene, reglages]);

  useEffect(() => {
    if (!scene || !conduite || enMain) return;
    let coupe: number | undefined;
    const suivre = () => {
      const { coupe: nouvelle, ...vue } = conduite(lecteur.t, scene.depart) ?? {};
      scene.viser(vue, nouvelle !== coupe);
      coupe = nouvelle;
    };
    suivre();
    return lecteur.abonner(suivre);
  }, [scene, conduite, enMain, lecteur]);

  const reprendre = () => {
    setEnMain(false);
    scene?.viser(null);
  };

  return (
    <div ref={boite} role="group" aria-label="La carte de la game en relief, avec la place estimée des dix joueurs" className={cn("scene relative overflow-hidden rounded-lg bg-fond", className)}>
      {!scene && <p role="status" className="absolute inset-0 flex items-center justify-center text-doux">Construction de la carte…</p>}
      {children}
      {scene && (
        <div role="group" aria-label="Caméra" className={cn("absolute right-2 bottom-2 z-10 flex gap-1 sm:right-3 sm:bottom-3", placeDesBoutons)}>
          {enMain && (
            <Button variant="outline" size="sm" onClick={reprendre} className="surgit">
              <VideoIcon />
              {rendre}
            </Button>
          )}
          <Button variant="outline" size="icon-sm" aria-label="Tourner à gauche" className="max-sm:hidden" onClick={() => scene.tourner(-0.5)}><RotateCwIcon /></Button>
          <Button variant="outline" size="icon-sm" aria-label="Tourner à droite" className="max-sm:hidden" onClick={() => scene.tourner(0.5)}><RotateCcwIcon /></Button>
          <Button variant="outline" size="icon-sm" aria-label="Dézoomer" onClick={() => scene.zoomer(1.35)}><MinusIcon /></Button>
          <Button variant="outline" size="icon-sm" aria-label="Zoomer" onClick={() => scene.zoomer(1 / 1.35)}><PlusIcon /></Button>
        </div>
      )}
    </div>
  );
}

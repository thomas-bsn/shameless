import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Seg } from "@/components/seg";
import { Button } from "@/components/ui/button";
import { heure, type Lecteur, useInstant, VITESSES } from "@/lib/lecteur-de-replay";
import type { Replay } from "@/lib/replay";
import { cn } from "@/lib/utils";

const CHOIX_DE_VITESSE = VITESSES.map((v) => [String(v), `×${v}`] as const);

/** L'heure de la game, à la seconde. */
export function Heure({ lecteur, className }: { lecteur: Lecteur; className?: string }) {
  return <span className={cn("tabular-nums", className)}>{useInstant(lecteur, (l) => heure(l.t))}</span>;
}

/** Lecture, vitesse et barre de temps. */
export function BarreDeLecture({ replay, lecteur }: { replay: Replay; lecteur: Lecteur }) {
  const enLecture = useInstant(lecteur, (l) => l.enLecture);
  const vitesse = useInstant(lecteur, (l) => l.vitesse);
  const curseur = useRef<HTMLInputElement>(null);
  const avancee = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const dessiner = () => {
      curseur.current!.value = String(lecteur.t);
      curseur.current!.setAttribute("aria-valuetext", heure(lecteur.t));
      avancee.current!.style.transform = `scaleX(${lecteur.t / replay.dureeMs})`;
    };
    dessiner();
    return lecteur.abonner(dessiner);
  }, [lecteur, replay]);

  const precedent = () => lecteur.aller(replay.evenements.findLast((e) => e.t < lecteur.t - lecteur.vitesse * 500)?.t ?? 0);
  const suivant = () => lecteur.aller(replay.evenements.find((e) => e.t > lecteur.t)?.t ?? replay.dureeMs);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative mx-1 my-3 h-2">
        <span className="absolute inset-0 overflow-hidden rounded-xs bg-gris">
          <span ref={avancee} className="block h-full origin-left bg-white" />
        </span>
        <input ref={curseur} type="range" min={0} max={replay.dureeMs} step={1000} defaultValue={0} aria-label="Moment de la game" onChange={(e) => lecteur.aller(Number(e.target.value))} className="barre-replay absolute -inset-x-1 -inset-y-2.5" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Événement précédent" onClick={precedent}>
            <SkipBackIcon />
          </Button>
          <Button size="icon" aria-label={enLecture ? "Pause" : "Lecture"} onClick={() => (enLecture ? lecteur.arreter() : lecteur.lire())}>
            {enLecture ? <PauseIcon className="fill-current" /> : <PlayIcon className="fill-current" />}
          </Button>
          <Button variant="ghost" size="icon" aria-label="Événement suivant" onClick={suivant}>
            <SkipForwardIcon />
          </Button>
        </div>
        <p className="text-doux">
          <Heure lecteur={lecteur} className="font-semibold text-white" /> / {heure(replay.dureeMs)}
        </p>
        <Seg label="Vitesse" options={CHOIX_DE_VITESSE} valeur={String(vitesse)} onChange={(v) => lecteur.changerVitesse(VITESSES.find((x) => String(x) === v)!)} />
        {replay.trajetsEstimes && <p className="text-sm text-doux sm:ml-auto">Trajets estimés à partir d'un relevé par minute</p>}
      </div>
    </div>
  );
}

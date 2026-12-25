import { SwordsIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { IconeDEvenement } from "@/components/replay/evenement";
import { reduireLesAnimations } from "@/lib/anime";
import { heure, type Lecteur, useInstant } from "@/lib/lecteur-de-replay";
import type { Moment } from "@/lib/replay";
import { APRES, AVANT } from "@/lib/regie";
import { cn } from "@/lib/utils";

/** Quels moments sont finis à l'instant lu : avant, ni leur score ni leur camp ne se montrent. */
function useFinis(liste: Moment[], lecteur: Lecteur): (i: number) => boolean {
  const finis = useInstant(lecteur, ({ t }) => liste.map((m) => (t >= m.a ? "1" : "0")).join(""));
  return (i) => finis[i] === "1";
}

const bordDuMoment = (moment: Moment, fini: boolean) => (fini && moment.side === "blue" ? "border-bleu" : fini && moment.side === "red" ? "border-rouge" : "border-gris");

/** Ce que dit un moment d'un coup d'œil : ses kills, bleus puis rouges, et l'icône de l'objectif pris ; en gris tant qu'il n'est pas fini. */
export function SigneDuMoment({ moment, sansKills = false, fini }: { moment: Moment; sansKills?: boolean; fini: boolean }) {
  const objectif = moment.evenements.find((e) => e.type === "objectif" || e.detail === "inhibiteur");
  const { blue, red } = moment.kills;
  const teinte = cn("size-5 transition-[filter] duration-500", !fini && "brightness-125 grayscale");
  const icone = objectif && <IconeDEvenement evenement={objectif} className={teinte} />;
  const prise = moment.evenements.find((e) => e.type !== "kill");
  if (sansKills || !fini) return icone ?? (prise && <IconeDEvenement evenement={prise} className={teinte} />) ?? <SwordsIcon aria-hidden className="size-4" />;
  return (
    <>
      {blue + red > 0 && !objectif && <SwordsIcon aria-hidden className="size-3.5 opacity-60" />}
      {blue + red > 0 && `${blue}/${red}`}
      {icone}
    </>
  );
}

/** La frise des moments clés : une lame par moment, qui se remplit pendant qu'on le regarde. */
export function Frise({ liste, rang, enCours, onChoisir, lecteur }: { liste: Moment[]; rang: number; enCours: boolean; onChoisir: (i: number) => void; lecteur: Lecteur }) {
  const bande = useRef<HTMLOListElement>(null);
  const jauge = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ol = bande.current;
    const li = ol?.children[Math.max(0, rang)];
    if (ol && li instanceof HTMLElement) ol.scrollTo?.({ left: li.offsetLeft - ol.clientWidth / 2 + li.clientWidth / 2, behavior: reduireLesAnimations() ? "auto" : "smooth" });
  }, [rang]);

  useLayoutEffect(() => {
    const moment = liste[rang];
    if (!moment) return;
    const remplir = () => {
      const part = (lecteur.t - moment.de + AVANT) / (moment.a - moment.de + AVANT + APRES);
      jauge.current?.style.setProperty("transform", `scaleX(${Math.max(0, Math.min(1, part))})`);
    };
    remplir();
    return lecteur.abonner(remplir);
  }, [lecteur, liste, rang, enCours]);

  const finis = useFinis(liste, lecteur);
  if (liste.length === 0) return null;
  return (
    <ol ref={bande} aria-label="Moments clés" className="relative flex gap-1 overflow-x-auto px-2 [scrollbar-width:none]">
      {liste.map((m, i) => {
        const actuel = i === rang && enCours;
        const nom = `${m.titre}, ${heure(m.de)}`;
        return (
          <li key={m.de} className="min-w-14 flex-1">
            <button
              type="button"
              title={nom}
              aria-label={nom}
              aria-current={actuel ? "true" : undefined}
              onClick={() => onChoisir(i)}
              className={cn(
                "relative h-18 w-full -skew-x-[7deg] overflow-hidden border-b-4 outline-offset-[-4px] transition-[background-color,color,translate] duration-300",
                bordDuMoment(m, finis(i)),
                actuel ? "bg-white text-black" : "bg-plan hover:-translate-y-1 hover:bg-plan2",
              )}
            >
              {actuel && <span ref={jauge} className="absolute inset-0 origin-left bg-black/15" />}
              <span className="relative flex h-full skew-x-[7deg] flex-col items-center justify-center gap-1">
                <span className="titre flex h-6 items-center gap-0.5 text-2xl">
                  <SigneDuMoment moment={m} fini={finis(i)} />
                </span>
                <span className={cn("text-xs tabular-nums", !actuel && "text-doux")}>{heure(m.de)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

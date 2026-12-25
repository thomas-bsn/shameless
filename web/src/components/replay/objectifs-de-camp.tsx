import { IconeObjectif, type Objectif } from "@/components/icones-de-jeu/icone-objectif";
import { Compteur } from "@/components/replay/equipe-vive";
import { iconeDElement } from "@/components/replay/evenement";
import { type Lecteur, useInstant } from "@/lib/lecteur-de-replay";
import { type Dragons, dragonsA, ELEMENTS } from "@/lib/objectifs";
import type { Cote, Replay } from "@/lib/replay";
import { cn } from "@/lib/utils";

const PRISES: [detail: string, icone: Objectif, surTrois?: true][] = [["grubs", "larve", true], ["herald", "heraut"], ["baron", "baron"], ["tour", "tourelle"], ["inhibiteur", "inhibiteur"]];

function Dragon({ element, className }: { element: string | null; className?: string }) {
  if (!element || !ELEMENTS[element]) return <span className={className}><IconeObjectif objectif="dragon" className="size-full" /></span>;
  return <img src={iconeDElement(element)} alt={ELEMENTS[element].dragon} title={ELEMENTS[element].dragon} className={className} />;
}

/** Ses dragons dans l'ordre, une lame chacun : la quatrième s'allume au point d'âme, puis porte l'âme. */
function LigneDeDragons({ dragons: { pris, pointDAme, ame, ancestraux }, side }: { dragons: Dragons; side: Cote }) {
  return (
    <div className={cn("flex items-center gap-1", side === "blue" && "flex-row-reverse")}>
      <ol aria-label="Dragons, dans l'ordre" className={cn("flex gap-0.5 sm:gap-1", side === "blue" && "flex-row-reverse")}>
        {Array.from({ length: Math.max(4, pris.length) }, (_, i) => (
          <li
            key={i}
            aria-hidden={i >= pris.length || undefined}
            className={cn(
              "flex h-6 w-5 -skew-x-[7deg] items-center justify-center border-b-2 bg-black/70 sm:h-8 sm:w-7",
              i < pris.length ? (side === "blue" ? "border-bleu" : "border-rouge") : "border-gris",
              i === 3 && pointDAme && "point-d-ame border-or",
              i === 3 && ame && "border-or bg-white/20",
            )}
          >
            {i < pris.length && <Dragon element={pris[i]!} className="tampon size-5 skew-x-[7deg] sm:size-6.5" />}
          </li>
        ))}
      </ol>
      {ancestraux > 0 && (
        <span className="tampon mx-1 flex items-center text-sm font-semibold">
          <Dragon element="elder" className="size-6 sm:size-8" />
          {ancestraux > 1 && `×${ancestraux}`}
        </span>
      )}
    </div>
  );
}

/** Tout ce qu'un camp a pris jusque-là : ses dragons et son âme, puis le reste en icônes et en nombres. */
export function ObjectifsDeCamp({ replay, lecteur, side }: { replay: Replay; lecteur: Lecteur; side: Cote }) {
  const dragons = JSON.parse(useInstant(lecteur, ({ t }) => JSON.stringify(dragonsA(replay.evenements, side, t)))) as Dragons;
  const comptes = useInstant(lecteur, ({ t }) => PRISES.map(([detail]) => replay.evenements.filter((e) => e.detail === detail && e.side === side && e.t <= t).length).join()).split(",");
  const ame = dragons.ame && ELEMENTS[dragons.ame];
  return (
    <section aria-label={side === "blue" ? "Objectifs des bleus" : "Objectifs des rouges"} className={cn("flex min-w-0 flex-1 flex-col gap-1 lg:items-center lg:gap-4", side === "blue" ? "items-end lg:flex-row-reverse" : "items-start lg:flex-row")}>
      <LigneDeDragons dragons={dragons} side={side} />
      <p className={cn("flex flex-wrap items-center gap-x-2 text-xs font-semibold sm:gap-x-2.5 sm:text-sm", side === "blue" && "justify-end")}>
        {(dragons.pointDAme || ame) && <span key={String(ame)} className="surgit titre text-base text-or sm:text-xl">{ame ? ame.ame : "Point d'âme"}</span>}
        {PRISES.map(([detail, icone, surTrois], i) =>
          comptes[i] === "0" ? null : (
            <span key={detail} className="inline-flex items-center gap-0.5 sm:gap-1">
              <IconeObjectif objectif={icone} equipe={side === "blue" ? 100 : 200} className="size-3.5 sm:size-4.5" />
              <Compteur valeur={surTrois ? `${comptes[i]}/3` : comptes[i]} />
            </span>
          ),
        )}
      </p>
    </section>
  );
}

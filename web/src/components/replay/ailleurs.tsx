import { CarteReplay } from "@/components/replay/carte-replay";
import { SigneDuMoment } from "@/components/replay/frise";
import type { Lecteur } from "@/lib/lecteur-de-replay";
import type { Action } from "@/lib/regie";
import type { Replay } from "@/lib/replay";
import { cn } from "@/lib/utils";

/** Ce qui se passe ailleurs pendant que la caméra est occupée : une petite carte, cliquable pour y aller. */
export function Ailleurs({ replay, lecteur, action, onSuivre, className }: { replay: Replay; lecteur: Lecteur; action: Action | null; onSuivre: (a: Action) => void; className?: string }) {
  if (!action?.centre) return null;
  return (
    <button
      type="button"
      onClick={() => onSuivre(action)}
      aria-label={`Passer à l'autre action : ${action.titre}`}
      className={cn("surgit group absolute z-10 w-28 overflow-hidden rounded-md border-b-4 border-gris bg-fond text-left shadow-[0_8px_30px_#000] sm:w-44", className)}
    >
      <CarteReplay replay={replay} lecteur={lecteur} cadrage={{ centre: action.centre, zoom: 3.4 }} className="pointer-events-none h-20 w-full sm:h-28" />
      <span className="titre flex items-center justify-between gap-2 px-2 py-1.5 text-base group-hover:bg-white group-hover:text-black sm:text-xl">
        <span className="truncate pt-0.5">{action.titre}</span>
        <span className="flex shrink-0 items-center gap-0.5"><SigneDuMoment moment={action} sansKills fini={false} /></span>
      </span>
    </button>
  );
}

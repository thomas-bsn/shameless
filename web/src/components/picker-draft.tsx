import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ErrorAlert } from "@/components/query-state";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { CarteDeJoueur, TeamCard } from "@/components/team-card";
import { Button } from "@/components/ui/button";
import { reduireLesAnimations } from "@/lib/anime";
import { joueursLibres } from "@/lib/picker";
import { cn } from "@/lib/utils";

type Picker = Schemas["PickerResponse"];
type Equipe = "A" | "B";

export const capitaineDe = (picker: Picker, equipe: Equipe) =>
  picker.players.find((p) => p.playerId === (equipe === "A" ? picker.capitaineA : picker.capitaineB));

/** Le temps de lire le résultat avant de passer aux choix. */
const LECTURE_MS = 1900;

/**
 * Pile ou face entre les deux Capitaines : une face chacun. L'API a déjà tiré au sort ; la pièce retombe sur celui qui
 * choisit en premier, et son côté prend toute la place.
 */
export function PileOuFace({ picker, onFin }: { picker: Picker; onFin: () => void }) {
  const [tombee, setTombee] = useState(reduireLesAnimations);
  const premier: Equipe = picker.premierPick === "B" ? "B" : "A";

  useEffect(() => {
    if (!tombee) return;
    const fin = setTimeout(onFin, LECTURE_MS);
    return () => clearTimeout(fin);
  }, [tombee, onFin]);

  return (
    <section aria-label="Pile ou face" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="titre text-6xl">Pile ou face</h1>
        <Button variant="ghost" onClick={onFin}>
          Commencer la draft
        </Button>
      </div>
      <div className={cn("scene relative flex h-[58vh] min-h-96 overflow-hidden rounded-xl bg-[#000]", tombee && "secoue")}>
        {(["A", "B"] as const).map((equipe) => {
          const capitaine = capitaineDe(picker, equipe);
          const gagne = tombee && equipe === premier;
          return (
            <div
              key={equipe}
              className={cn(
                "relative min-w-0 basis-0 overflow-hidden transition-[flex-grow,filter] duration-700 ease-sec",
                gagne ? "grow-[4] brightness-110" : tombee ? "grow brightness-30 grayscale" : "grow-[2] brightness-60",
              )}
            >
              <PortraitJoueur large playerId={capitaine?.playerId} prenom={capitaine?.prenom ?? "?"} />
              <span className="absolute inset-0 bg-linear-to-t from-black/90 to-transparent to-60%" />
              <span className={cn("absolute bottom-6 px-4 whitespace-nowrap sm:px-8", equipe === "B" ? "right-0 text-right" : "left-0")}>
                <span className={cn("titre block transition-all duration-700 ease-sec", gagne ? "text-[clamp(56px,9vw,132px)]" : "text-[clamp(30px,5vw,72px)]")}>
                  {capitaine?.prenom}
                </span>
                {gagne && (
                  <span role="status" className="tampon mt-2 inline-block rounded bg-or px-3 py-1 text-lg font-bold text-black">
                    Choisit en premier
                  </span>
                )}
              </span>
            </div>
          );
        })}
        <div aria-hidden className={cn("piece-scene", tombee && "partie")}>
          {tombee && <span className="onde-piece" />}
          <div className="piece-vol" onAnimationEnd={(e) => e.animationName === "piece-vol" && setTombee(true)}>
            <div className={cn("piece-tour", premier === "B" && "face-b")}>
              {(["A", "B"] as const).map((equipe) => {
                const capitaine = capitaineDe(picker, equipe);
                return (
                  <span key={equipe} className="cote overflow-hidden">
                    <PortraitJoueur playerId={capitaine?.playerId} prenom={capitaine?.prenom ?? "?"} />
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Les Capitaines choisissent leurs joueurs, chacun son tour : un clic sur une carte la place dans l'Équipe. */
export function DraftDesJoueurs({ picker }: { picker: Picker }) {
  const queryClient = useQueryClient();
  const equipe = picker.equipeAuTrait as Equipe;
  const pick = $api.useMutation("post", "/soirees/open/picker/draft/picks", {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["get", "/soirees/open"] }),
  });
  const libres = joueursLibres(picker).sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));

  return (
    <div className="flex flex-col gap-5">
      <h1 className="titre text-6xl">
        <span role="status">{capitaineDe(picker, equipe)?.prenom ?? `L'équipe ${equipe}`} choisit</span>
      </h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <TeamCard equipe="A" players={picker.teamA} cost={picker.teamACost} capitaine={picker.capitaineA} highlighted={equipe === "A"} places />
        <TeamCard equipe="B" players={picker.teamB} cost={picker.teamBCost} capitaine={picker.capitaineB} highlighted={equipe === "B"} places />
      </div>
      {pick.isError && <ErrorAlert error={pick.error} />}
      <ul aria-label="Joueurs à choisir" className="flex flex-wrap gap-2">
        {libres.map((p) => (
          <li key={p.playerId} className="aspect-[4/5] w-[31%] sm:w-36">
            <button
              type="button"
              aria-label={`Choisir ${p.prenom}`}
              disabled={pick.isPending}
              onClick={() => pick.mutate({ body: { equipe, playerId: p.playerId } })}
              className="relative size-full rounded-lg text-left transition-transform duration-200 hover:-translate-y-1.5 hover:ring-3 hover:ring-white disabled:opacity-60"
            >
              <CarteDeJoueur joueur={p} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

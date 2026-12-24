import { TrophyIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Button } from "@/components/ui/button";
import { equipeLabel, serieApres, vainqueurDeLaSerie } from "@/lib/effet-serie";
import { cn } from "@/lib/utils";
import { Pied, type Retour } from "./pied";
import { useRelire } from "./use-relire";

type Recap = Schemas["GameRecapResponse"];

const EQUIPES = ["A", "B"] as const;

/** Qui a gagné : l'équipe gagnante, et ce que ce changement fait à la Série et aux costs. */
export function OngletResultat({ game, onFermer }: { game: Recap; onFermer: () => void }) {
  const relire = useRelire();
  const [choix, setChoix] = useState<string | null>(null);
  const [retour, setRetour] = useState<Retour>(null);
  const vers = choix ?? game.winner;
  const change = vers !== game.winner;
  const corriger = $api.useMutation("put", "/games/{id}/correction", {
    onMutate: () => setRetour(null),
    onError: (erreur) => setRetour({ type: "erreur", erreur }),
    onSuccess: async () => {
      setChoix(null);
      setRetour({ type: "ok", texte: "Enregistré." });
      await relire();
    },
  });

  const avantSerie = vainqueurDeLaSerie(game);
  const apres = serieApres(game, game.winner, vers);

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">Équipe gagnante</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {EQUIPES.map((id) => (
            <label
              key={id}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-fond p-4 opacity-60 hover:opacity-100 has-checked:bg-plan2 has-checked:opacity-100 has-checked:ring-2 has-checked:ring-vert has-focus-visible:outline-2"
            >
              <input type="radio" name="vainqueur" className="sr-only" checked={vers === id} onChange={() => setChoix(id)} />
              <span className={cn("titre text-3xl", (id === "A" ? game.teamASide : game.teamBSide).toLowerCase() === "blue" ? "text-bleu" : "text-rouge")}>
                Équipe {id}
              </span>
              {vers === id && (
                <span className="flex items-center gap-2 font-medium text-vert">
                  <TrophyIcon aria-hidden className="size-4.5" />
                  Gagnante
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>
      {change && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-plan2 p-4">
          <p className="font-semibold">Effet de ce changement</p>
          {game.seriesId != null && (
            <>
              <p className="flex justify-between gap-2">
                <span>Série BO{game.bestOf}</span>{" "}
                <span>
                  {game.teamAWins} – {game.teamBWins} → <strong>{apres.teamAWins} – {apres.teamBWins}</strong>
                </span>
              </p>
              {avantSerie !== vainqueurDeLaSerie(apres) && (
                <p className="flex justify-between gap-2">
                  <span>Vainqueur de la Série</span>{" "}
                  <span>
                    {equipeLabel(avantSerie)} → <strong>{equipeLabel(vainqueurDeLaSerie(apres))}</strong>
                  </span>
                </p>
              )}
            </>
          )}
          <p className="flex justify-between gap-2">
            <span>Costs recalculés</span>{" "}
            <span className="text-doux">10 joueurs</span>
          </p>
        </div>
      )}
      <Pied info={change ? "1 changement non enregistré" : undefined} retour={retour}>
        <Button variant="outline" onClick={onFermer}>
          Fermer
        </Button>
        <Button
          disabled={!change || corriger.isPending}
          onClick={() => corriger.mutate({ params: { path: { id: game.id } }, body: { winner: vers, teamA: null, teamB: null } })}
        >
          Enregistrer
        </Button>
      </Pied>
    </div>
  );
}

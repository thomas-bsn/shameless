import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { ErrorAlert } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { roleJoue, trierParRole } from "@/lib/game";
import { cn } from "@/lib/utils";
import { Pied, type Retour } from "./pied";
import { useRelire } from "./use-relire";

type Recap = Schemas["GameRecapResponse"];
type Equipes = { A: number[]; B: number[] };


/** Les lignes de chaque équipe suivent toujours Top, Jungle, Mid, ADC, Support d'après le rôle joué, quel que soit l'ordre reçu. */
const rangees = (game: Recap) => ({ A: trierParRole(game.teamA), B: trierParRole(game.teamB) });

const composition = (game: Recap): Equipes => {
  const { A, B } = rangees(game);
  return { A: A.map((p) => p.playerId), B: B.map((p) => p.playerId) };
};

/** La composition des deux équipes : un joueur déjà placé est grisé dans toutes les listes. */
export function OngletComposition({ game, onFermer }: { game: Recap; onFermer: () => void }) {
  const actuelle = composition(game);
  return <Formulaire key={JSON.stringify(actuelle)} game={game} actuelle={actuelle} onFermer={onFermer} />;
}

function Formulaire({ game, actuelle, onFermer }: { game: Recap; actuelle: Equipes; onFermer: () => void }) {
  const lignes = rangees(game);
  const relire = useRelire();
  const joueurs = $api.useQuery("get", "/players");
  const [equipes, setEquipes] = useState<Equipes>(actuelle);
  const [retour, setRetour] = useState<Retour>(null);
  const corriger = $api.useMutation("put", "/games/{id}/correction", {
    onMutate: () => setRetour(null),
    onError: (erreur) => setRetour({ type: "erreur", erreur }),
    onSuccess: async () => {
      setRetour({ type: "ok", texte: "Enregistré." });
      await relire();
    },
  });

  const noms = new Map<number, string>([...game.teamA, ...game.teamB].map((p) => [p.playerId, p.prenom]));
  for (const j of joueurs.data ?? []) noms.set(j.id, j.prenom);
  const options = [...noms].sort((a, b) => a[1].localeCompare(b[1], "fr"));

  const choisir = (equipe: "A" | "B", index: number, id: number) => {
    setRetour(null);
    setEquipes((e) => ({ ...e, [equipe]: e[equipe].map((v, i) => (i === index ? id : v)) }));
  };
  const placeDans = (id: number, equipe: "A" | "B", index: number) => {
    for (const e of ["A", "B"] as const) {
      const i = equipes[e].indexOf(id);
      if (i >= 0 && !(e === equipe && i === index)) return e;
    }
    return null;
  };
  const modifiees = (["A", "B"] as const).reduce((n, e) => n + equipes[e].filter((id, i) => id !== actuelle[e][i]).length, 0);

  return (
    <div className="flex flex-col gap-4">
      {joueurs.isError && <ErrorAlert error={joueurs.error} />}
      <div className="grid gap-5 sm:grid-cols-2">
        {(["A", "B"] as const).map((equipe) => (
          <div key={equipe} className="flex flex-col gap-2">
            <h3 className={cn("titre text-2xl", (equipe === "A" ? game.teamASide : game.teamBSide).toLowerCase() === "blue" ? "text-bleu" : "text-rouge")}>
              Équipe {equipe}
            </h3>
            {equipes[equipe].map((id, i) => {
              const place = lignes[equipe][i];
              const role = place && roleJoue(place);
              return (
                <div key={i} className="flex items-center gap-2">
                  <span className="flex w-7 shrink-0 justify-center text-doux">{role ? <IconeRole role={role} className="size-6" /> : i + 1}</span>
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-md">
                    <PortraitJoueur playerId={id} prenom={noms.get(id) ?? "?"} champion={place?.championId} />
                  </span>
                  <select
                    aria-label={`Équipe ${equipe}, joueur ${i + 1}`}
                    className={cn("champ-saisie w-full min-w-0", id !== actuelle[equipe][i] && "text-or")}
                    value={id}
                    onChange={(e) => choisir(equipe, i, Number(e.target.value))}
                  >
                    {options.map(([joueurId, prenom]) => {
                      const ailleurs = placeDans(joueurId, equipe, i);
                      return (
                        <option key={joueurId} value={joueurId} disabled={ailleurs !== null}>
                          {ailleurs ? `${prenom} (déjà en équipe ${ailleurs})` : prenom}
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <Pied info={modifiees > 0 ? `${modifiees} changement${modifiees > 1 ? "s" : ""} non enregistré${modifiees > 1 ? "s" : ""}` : undefined} retour={retour}>
        <Button variant="outline" onClick={onFermer}>
          Fermer
        </Button>
        <Button
          disabled={modifiees === 0 || corriger.isPending}
          onClick={() => corriger.mutate({ params: { path: { id: game.id } }, body: { winner: null, teamA: equipes.A, teamB: equipes.B } })}
        >
          Enregistrer la composition
        </Button>
      </Pied>
    </div>
  );
}

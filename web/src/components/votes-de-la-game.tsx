import { $api, type Schemas } from "@/api/client";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";

const heureLabel = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Les votes de LA GROSSE MERDE d'une Game, déposés dans Discord : statut, gagnants et décompte des voix. */
export function VotesDeLaGame({ gameId }: { gameId: number }) {
  const votes = $api.useQuery("get", "/games/{id}/votes", { params: { path: { id: gameId } } });

  return (
    <section aria-labelledby="votes-titre" className="flex flex-col gap-3">
      <h2 id="votes-titre" className="titre text-3xl">
        Votes
      </h2>
      {votes.isPending ? (
        <LoadingRows />
      ) : votes.isError ? (
        <ErrorAlert error={votes.error} />
      ) : (
        <Resultats votes={votes.data} />
      )}
    </section>
  );
}

function Resultats({ votes }: { votes: Schemas["ResultatsDesVotes"] }) {
  if (votes.statut === "a_venir")
    return <p className="text-doux">Les votes ouvriront dans Discord à la fin de la Game.</p>;

  const votants = `${votes.votants} votant${votes.votants > 1 ? "s" : ""}`;
  if (votes.statut === "ouverts")
    return (
      <>
        <p className="text-doux">
          {votes.fermetureLe
            ? `Votes ouverts dans Discord jusqu'à ${heureLabel(votes.fermetureLe)} · ${votants}`
            : `Votes ouverts dans Discord · ${votants}`}
        </p>
        <p className="text-doux">Les gagnants et le décompte des voix seront dévoilés à la clôture.</p>
      </>
    );

  return (
    <>
      <p className="text-doux">{`Votes clos · ${votants}`}</p>
      <Titre resultat={votes.dofd} />
    </>
  );
}

/** Le titre et le décompte des voix, le plus voté d'abord ; une égalité donne plusieurs gagnants. */
function Titre({ resultat }: { resultat: Schemas["ResultatDuTitre"] }) {
  const max = Math.max(1, ...resultat.decompte.map((v) => v.voix));
  const gagnants = resultat.decompte.filter((v) => resultat.gagnants.includes(v.playerId));
  return (
    <div role="group" aria-label={GROSSE_MERDE} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Crottin className="size-14" />
        <div>
          <h3 className="text-crottin">{GROSSE_MERDE} de la game</h3>
          <p className="titre text-4xl">{gagnants.length ? gagnants.map((v) => v.prenom).join(", ") : "Aucun vote"}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-2">
        {resultat.decompte.map((v) => (
          <li key={v.playerId} className="flex items-center gap-3">
            <span className="w-20 truncate">{v.prenom}</span>
            <progress
              aria-hidden
              value={v.voix}
              max={max}
              className="h-2 min-w-0 flex-1 appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-crottin [&::-webkit-progress-bar]:bg-plan2 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-crottin"
            />
            <span className="chiffre text-right text-sm">{v.voix} voix</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

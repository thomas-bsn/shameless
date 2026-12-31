import { $api, type Schemas } from "@/api/client";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";
import { cn } from "@/lib/utils";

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
      <Titre resultat={votes.dofd} votes={votes} />
    </>
  );
}

/** Une couleur par joueur voté, dans l'ordre du décompte : le trait de l'anneau et la pastille de la légende. */
const COULEURS = [
  ["stroke-crottin", "bg-crottin"],
  ["stroke-violet-400", "bg-violet-400"],
  ["stroke-bleu", "bg-bleu"],
  ["stroke-vert", "bg-vert"],
  ["stroke-rouge", "bg-rouge"],
  ["stroke-or", "bg-or"],
] as const;
const couleur = (i: number) => COULEURS[i % COULEURS.length]!;

/**
 * Le titre en anneau : une part par joueur voté, le gagnant au centre (plusieurs en cas d'égalité), et les
 * votants de chaque joueur sous son nom, avec leur photo Discord.
 */
function Titre({ resultat, votes }: { resultat: Schemas["ResultatDuTitre"]; votes: Schemas["ResultatsDesVotes"] }) {
  const total = resultat.decompte.reduce((somme, v) => somme + v.voix, 0);
  const gagnants = resultat.decompte.filter((v) => resultat.gagnants.includes(v.playerId));
  // Le début de chaque part de l'anneau, en % du tour.
  const debuts = resultat.decompte.map((_, i) => resultat.decompte.slice(0, i).reduce((somme, v) => somme + (total ? (v.voix / total) * 100 : 0), 0));
  return (
    <div role="group" aria-label={GROSSE_MERDE} className="flex flex-col gap-4">
      <div className="relative mx-auto size-52">
        <svg viewBox="0 0 42 42" aria-hidden className="size-full -rotate-90">
          <circle cx="21" cy="21" r="15.915" fill="none" strokeWidth="5" className="stroke-white/5" />
          {resultat.decompte.map((v, i) => {
            const part = total ? (v.voix / total) * 100 : 0;
            return (
              <circle key={v.playerId} cx="21" cy="21" r="15.915" fill="none" strokeWidth="5" strokeDasharray={`${part} ${100 - part}`} strokeDashoffset={-debuts[i]!} className={couleur(i)[0]} />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          <Crottin className="size-10" />
          <p className="titre text-3xl leading-none">{gagnants.length ? gagnants.map((v) => v.prenom).join(", ") : "Aucun vote"}</p>
          {gagnants[0] && <p className="mt-1 text-xs text-doux">{`${gagnants[0].voix} voix sur ${total}`}</p>}
        </div>
      </div>
      <ul className="flex flex-col gap-1">
        {resultat.decompte.map((v, i) => {
          const votants = votes.bulletins.filter((b) => b.dofdPlayerId === v.playerId);
          return (
            <li key={v.playerId} className="flex flex-col gap-1 rounded-lg px-2 py-1.5">
              <span className="flex items-center gap-2">
                <span aria-hidden className={cn("size-3 shrink-0 rounded", couleur(i)[1])} />
                <span className="min-w-0 flex-1 truncate font-semibold">{v.prenom}</span>
                <span className="chiffre text-sm text-doux">{v.voix} voix</span>
              </span>
              {votants.length > 0 && (
                <span role="group" aria-label={`Votes pour ${v.prenom}`} className="flex flex-wrap gap-1.5 pl-5">
                  {votants.map((b, j) => (
                    <span key={`${b.votantNom}-${j}`} className="flex items-center gap-1 rounded-full bg-white/5 py-0.5 pr-2 pl-0.5 text-xs text-zinc-300">
                      {b.votantAvatarUrl && <img src={b.votantAvatarUrl} alt="" className="size-4 rounded-full" />}
                      {b.votantNom}
                    </span>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {votes.anonymes > 0 && (
        <p className="text-sm text-doux">{`${votes.anonymes} vote${votes.anonymes > 1 ? "s" : ""} anonyme${votes.anonymes > 1 ? "s" : ""}, d'avant les votes nominatifs`}</p>
      )}
    </div>
  );
}

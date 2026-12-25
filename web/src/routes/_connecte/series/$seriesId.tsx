import { createFileRoute, Link } from "@tanstack/react-router";
import { SlidersHorizontalIcon } from "lucide-react";
import { $api, type Schemas } from "@/api/client";
import { ChampionsJoues } from "@/components/champions-joues";
import { DraftChampionsTerminee } from "@/components/draft-champions-organisateur";
import { GameLinkCard } from "@/components/game-link-card";
import { Page } from "@/components/page";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { FlecheDeRetour, formeDeRetour } from "@/components/retour";
import { TeamCard } from "@/components/team-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { avecRolesJoues, outcomeLabel, sideLabel } from "@/lib/series";
import { sideTextClass } from "@/lib/tier-styles";
import { useConnecte } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_connecte/series/$seriesId")({
  component: SeriePage,
});

type Series = Schemas["SeriesResponse"];

function SeriePage() {
  const { seriesId } = Route.useParams();
  const id = Number(seriesId);
  const series = $api.useQuery("get", "/series/{id}", { params: { path: { id } } });

  return (
    <Page className="flex flex-col gap-8">
      <Link to="/soiree" className={cn(formeDeRetour, "mb-0")}>
        <FlecheDeRetour />
        Ce soir
      </Link>
      {series.isPending ? (
        <LoadingRows />
      ) : series.isError ? (
        <ErrorAlert error={series.error} />
      ) : (
        <SerieView series={series.data} />
      )}
    </Page>
  );
}

/**
 * La Page de la Série (ADR 0017) : un récap à lien stable, sans secret ni commande. Les commandes de
 * l'organisateur vivent dans l'Espace organisateur, dont le bouton n'est offert qu'à une session connectée.
 */
function SerieView({ series }: { series: Series }) {
  const connecte = useConnecte();
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="titre flex items-center gap-3 text-6xl">
            Série BO{series.format}
            {series.fearless && <Badge variant="outline">Fearless</Badge>}
          </h1>
          <p className="mt-2 text-lg text-zinc-300">{outcomeLabel(series)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {connecte && (
            <Button asChild variant="outline">
              <Link to="/series/$seriesId/organisateur" params={{ seriesId: String(series.seriesId) }}>
                <SlidersHorizontalIcon />
                Espace organisateur
              </Link>
            </Button>
          )}
          <p aria-label="Score" className="titre text-7xl">
            <span className={cn(series.winningTeam === "B" && "opacity-35")}>A {series.teamAWins}</span>
            <span className="mx-3 text-zinc-600">–</span>
            <span className={cn(series.winningTeam === "A" && "opacity-35")}>{series.teamBWins} B</span>
          </p>
        </div>
      </div>

      <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
        <TeamCard equipe="A" players={avecRolesJoues(series.teamA, series.games, "A")} />
        <TeamCard equipe="B" players={avecRolesJoues(series.teamB, series.games, "B")} />
      </div>

      <GamesList series={series} />
    </>
  );
}

function GamesList({ series }: { series: Series }) {
  if (series.games.length === 0) return null;

  return (
    <section aria-labelledby="games-serie" className="flex flex-col gap-3">
      <h2 id="games-serie" className="titre text-4xl">
        Games
      </h2>
      <ol aria-label="Games de la série" className="flex flex-col gap-2">
        {series.games.map((g, index) => (
          <li key={g.id}>
            <GameLinkCard
              gameId={g.id}
              label={`Voir la game ${index + 1}`}
              header={
                <>
                  Game {index + 1} · Équipe A <span className={sideTextClass(g.teamASide)}>{sideLabel(g.teamASide)}</span> ·
                  Équipe B <span className={sideTextClass(g.teamBSide)}>{sideLabel(g.teamBSide)}</span>
                </>
              }
              badge={
                g.winner ? (
                  <Badge variant="secondary">Équipe {g.winner} gagne</Badge>
                ) : (
                  <Badge variant="outline">En attente</Badge>
                )
              }
            >
              <div className="flex flex-col gap-2 px-3 py-2">
                <ChampionsJoues game={g} />
                {g.status === "completed" && <DraftChampionsTerminee gameId={g.id} />}
              </div>
            </GameLinkCard>
          </li>
        ))}
      </ol>
    </section>
  );
}

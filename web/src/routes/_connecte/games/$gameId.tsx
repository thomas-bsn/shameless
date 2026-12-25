import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BarreDOngletsGame } from "@/components/barre-d-onglets-game";
import { VueEnCibles } from "@/components/game-cibles";
import { useVueDeGame } from "@/lib/vue-de-game";
import { $api, type Schemas } from "@/api/client";
import { OngletCourbes } from "@/components/game-courbes";
import { OngletRunes } from "@/components/game-runes";
import { ResumeSansStats, ResumeScoreboard } from "@/components/game-resume";
import { OngletDetails } from "@/components/game-stats-onglets";
import { OngletDuels } from "@/components/game-duels";
import { OngletReplay } from "@/components/game-replay";
import { Page } from "@/components/page";
import { EnteteDeGame } from "@/components/game-entete";
import { GameClips } from "@/components/game-clips";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { PronosticsDeLaGame } from "@/components/pronostics-de-la-game";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { VotesDeLaGame } from "@/components/votes-de-la-game";
import { estSaisieAMain } from "@/lib/game";
import { cn } from "@/lib/utils";

/** La page d'une Game : c'est le lien de récap posté par le bot Discord. */
export const Route = createFileRoute("/_connecte/games/$gameId")({
  component: GamePage,
});

type Recap = Schemas["GameRecapResponse"];

function GamePage() {
  const { gameId } = Route.useParams();
  const game = $api.useQuery("get", "/games/{id}", { params: { path: { id: Number(gameId) } } });

  if (game.isPending) return <Page><LoadingRows /></Page>;
  if (game.isError) return <Page><ErrorAlert error={game.error} /></Page>;
  return <Recit key={gameId} game={game.data} />;
}

function Recit({ game }: { game: Recap }) {
  const saisieAMain = estSaisieAMain(game);
  const [vue, choisirVue] = useVueDeGame();
  // Général (liste) et Cibles sont deux vues du même résumé : on retient la dernière visitée.
  const [onglet, setOnglet] = useState<string>(vue === "cibles" ? "cibles" : "general");
  const changerOnglet = (valeur: string) => {
    setOnglet(valeur);
    if (valeur === "general") choisirVue("liste");
    if (valeur === "cibles") choisirVue("cibles");
  };

  // Le replay prend toute la largeur, les votes et les clips passent dessous.
  const enLarge = onglet === "replay";

  return (
    <>
      <EnteteDeGame game={game} />
      <Page className={cn("grid gap-x-10 gap-y-9 pt-4", !enLarge && "lg:grid-cols-[minmax(0,1fr)_300px]")}>
        <Tabs value={onglet} onValueChange={changerOnglet} className="min-w-0 gap-4">
          <BarreDOngletsGame />
          <TabsContent value="general" className="flex flex-col gap-6">
            {saisieAMain ? <ResumeSansStats game={game} /> : <ResumeScoreboard game={game} />}
          </TabsContent>
          <TabsContent value="duels">{saisieAMain ? <ResumeSansStats game={game} /> : <OngletDuels game={game} />}</TabsContent>
          <TabsContent value="cibles">
            <VueEnCibles game={game} />
          </TabsContent>
          <TabsContent value="courbes">
            <OngletCourbes game={game} />
          </TabsContent>
          <TabsContent value="details">{saisieAMain ? <ResumeSansStats game={game} /> : <OngletDetails game={game} />}</TabsContent>
          <TabsContent value="runes">{saisieAMain ? <ResumeSansStats game={game} /> : <OngletRunes game={game} />}</TabsContent>
          <TabsContent value="replay">
            <OngletReplay game={game} />
          </TabsContent>
        </Tabs>
        <aside className="flex min-w-0 flex-col gap-9">
          <VotesDeLaGame gameId={game.id} />
          <PronosticsDeLaGame gameId={game.id} />
          <GameClips gameId={game.id} />
        </aside>
      </Page>
    </>
  );
}

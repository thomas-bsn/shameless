import { useState } from "react";
import type { Schemas } from "@/api/client";
import { BarreDOngletsGame } from "@/components/barre-d-onglets-game";
import { VueEnCibles } from "@/components/game-cibles";
import { OngletCourbes } from "@/components/game-courbes";
import { OngletDuels } from "@/components/game-duels";
import { EnteteDeGame } from "@/components/game-entete";
import { OngletHeatmap } from "@/components/game-heatmap";
import { OngletReplay } from "@/components/game-replay";
import { ResumeSansStats, ResumeScoreboard } from "@/components/game-resume";
import { OngletRunes } from "@/components/game-runes";
import { OngletDetails } from "@/components/game-stats-onglets";
import { GameClips } from "@/components/game-clips";
import { Page } from "@/components/page";
import { LiensDeSerie } from "@/components/preparation-de-serie";
import { PronosticsDeLaGame } from "@/components/pronostics-de-la-game";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { VotesDeLaGame } from "@/components/votes-de-la-game";
import { estSaisieAMain } from "@/lib/game";
import { useConnecte } from "@/lib/session";
import { useVueDeGame } from "@/lib/vue-de-game";
import { cn } from "@/lib/utils";

type Recap = Schemas["GameRecapResponse"];

/**
 * La page d'une Game, sous son en-tête : onglets de stats et replay, votes, pronostics et clips à côté. Une game de test
 * (testId) a la même page, sans votes, pronostics, clips ni correction : elle ne compte nulle part. Ouverte par son lien public, une game n'a que ce qui se lit sans compte, et lit aussi son replay par ce lien.
 */
export function RecitDeGame({ game, testId, lien }: { game: Recap; testId?: number; lien?: string }) {
  const saisieAMain = estSaisieAMain(game);
  const [vue, choisirVue] = useVueDeGame();
  // Général (liste) et Cibles sont deux vues du même résumé : on retient la dernière visitée.
  const [onglet, setOnglet] = useState<string>(vue === "cibles" ? "cibles" : "general");
  const changerOnglet = (valeur: string) => {
    setOnglet(valeur);
    if (valeur === "general") choisirVue("liste");
    if (valeur === "cibles") choisirVue("cibles");
  };

  // Le replay et la heatmap prennent toute la largeur, les votes et les clips passent dessous.
  const seule = testId != null || lien != null;
  const connecte = useConnecte();
  const enCours = !seule && game.status === "pending";
  const enLarge = onglet === "replay" || onglet === "heatmap" || seule;

  // Pendant la draft et la partie, pas encore de stats : on vient ici chercher les liens.
  if (enCours) {
    return (
      <>
        <EnteteDeGame game={game} />
        <Page className="flex flex-col gap-9 pt-4">
          {connecte && game.seriesId != null && <LiensDeSerie seriesId={game.seriesId} titre="Liens de la série" />}
          <PronosticsDeLaGame gameId={game.id} />
          <VotesDeLaGame gameId={game.id} />
          <GameClips gameId={game.id} />
        </Page>
      </>
    );
  }

  return (
    <>
      <EnteteDeGame game={game} testId={testId} lectureSeule={lien != null} />
      <Page className="pt-4">
        <Tabs value={onglet} onValueChange={changerOnglet} className="gap-4">
          {/* Au-dessus des deux colonnes : les huit onglets n'entrent pas dans celle de gauche. */}
          <BarreDOngletsGame />
          <div className={cn("grid gap-x-10 gap-y-9", !enLarge && "lg:grid-cols-[minmax(0,1fr)_300px]")}>
            <div className="min-w-0">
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
                <OngletReplay game={game} testId={testId} lien={lien} />
              </TabsContent>
              <TabsContent value="heatmap">
                <OngletHeatmap game={game} testId={testId} lien={lien} />
              </TabsContent>
            </div>
            {!seule && (
              <aside className="flex min-w-0 flex-col gap-9">
                <VotesDeLaGame gameId={game.id} />
                <PronosticsDeLaGame gameId={game.id} />
                <GameClips gameId={game.id} />
              </aside>
            )}
          </div>
        </Tabs>
      </Page>
    </>
  );
}

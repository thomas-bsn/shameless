import { lazy, Suspense } from "react";
import type { Schemas } from "@/api/client";
import { SansReplay } from "@/components/game-replay";
import { ErrorAlert } from "@/components/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { problemStatus } from "@/lib/problem";
import { useAmenerEnHaut } from "@/lib/use-amener-en-haut";
import { useReplayDeGame } from "@/lib/use-replay-de-game";

const HeatmapFaille = lazy(() => import("@/components/replay/heatmap-faille"));

function EnChargement() {
  return (
    <div role="status">
      <span className="sr-only">Chargement de la heatmap</span>
      <Skeleton className="aspect-square w-full max-w-195" />
    </div>
  );
}

type Source = { game: Schemas["GameRecapResponse"]; testId?: number; lien?: string };

/** L'onglet Heatmap : où l'on meurt, où l'on tue et où l'on passe son temps, d'après le replay. */
export function OngletHeatmap(source: Source) {
  const haut = useAmenerEnHaut<HTMLDivElement>();
  return (
    <div ref={haut} className="scroll-mt-34">
      <Contenu {...source} />
    </div>
  );
}

function Contenu({ game, testId, lien }: Source) {
  const { data: replay, error, isPending, refetch } = useReplayDeGame({ gameId: game.id, testId, lien });
  if (isPending) return <EnChargement />;
  if (!replay)
    return problemStatus(error) === 404 ? (
      <SansReplay>La heatmap se dessine à partir du replay, que le Companion enregistre à la fin d'une game.</SansReplay>
    ) : (
      <ErrorAlert error={error} onRetry={() => void refetch()} />
    );
  return (
    <Suspense fallback={<EnChargement />}>
      <HeatmapFaille replay={replay} />
    </Suspense>
  );
}

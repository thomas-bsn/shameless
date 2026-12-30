import { lazy, Suspense, useMemo } from "react";
import type { Schemas } from "@/api/client";
import { ErrorAlert } from "@/components/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { problemStatus } from "@/lib/problem";
import { useAmenerEnHaut } from "@/lib/use-amener-en-haut";
import { useReplayDeGame } from "@/lib/use-replay-de-game";

// Le lecteur, et la 3D avec lui, ne se télécharge qu'à l'ouverture de l'onglet.
const ReplayFaille = lazy(() => import("@/components/replay/replay-faille"));

/** Le numéro du sort Téléportation chez Riot. */
const TELEPORTATION = 12;

function EnChargement() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Chargement du replay</span>
      <Skeleton className="h-[90vw] w-full lg:h-[max(37.5rem,100dvh-8.5rem)]" />
    </div>
  );
}

export function SansReplay({ children }: { children: string }) {
  return (
    <div className="rounded-xl bg-plan px-6 py-14 text-center">
      <h2 className="titre text-4xl">Pas de replay pour cette game</h2>
      <p className="mx-auto mt-4 max-w-prose text-zinc-300">{children}</p>
    </div>
  );
}

interface Source {
  game: Schemas["GameRecapResponse"];
  testId?: number;
  /** Le lien public de la game : le visiteur n'a pas d'autre accès. */
  lien?: string;
}

/** L'onglet Replay 3D, amené sous la barre d'onglets : la carte remplit l'écran, elle serait sinon cachée sous le grand en-tête. */
export function OngletReplay({ game, testId, lien }: Source) {
  const haut = useAmenerEnHaut<HTMLDivElement>();
  return (
    <div ref={haut} className="scroll-mt-34">
      <Contenu game={game} testId={testId} lien={lien} />
    </div>
  );
}

/** Les dix joueurs sur la carte, du début à la fin, ou pourquoi il n'y a rien à rejouer. */
function Contenu({ game, testId, lien }: Source) {
  const { data: replay, error, isPending, refetch } = useReplayDeGame({ gameId: game.id, testId, lien });
  const teleporteurs = useMemo(() => {
    const participants = [...game.teamA, ...game.teamB];
    return Object.fromEntries(
      (replay?.joueurs ?? []).map(({ joueur, playerId }) => {
        const { spell1Id, spell2Id } = participants.find((p) => p.playerId === playerId)?.details ?? {};
        return [joueur, spell1Id == null || spell2Id == null ? null : [spell1Id, spell2Id].includes(TELEPORTATION)];
      }),
    );
  }, [game, replay]);

  if (isPending) return <EnChargement />;
  if (!replay)
    return problemStatus(error) === 404 ? (
      <SansReplay>Le Companion l'enregistre à la fin d'une game. Cette game a été jouée avant, saisie à la main, ou envoyée par un Companion trop ancien.</SansReplay>
    ) : (
      <ErrorAlert error={error} onRetry={() => void refetch()} />
    );
  if (replay.positions.length === 0 || replay.dureeMs === 0) return <SansReplay>Le Companion n'a reçu aucune position : la game s'est sans doute arrêtée trop tôt.</SansReplay>;
  return (
    <Suspense fallback={<EnChargement />}>
      <ReplayFaille replay={replay} teleporteurs={teleporteurs} />
    </Suspense>
  );
}

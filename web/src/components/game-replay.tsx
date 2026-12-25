import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { $api, type Schemas } from "@/api/client";
import { ErrorAlert } from "@/components/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { reduireLesAnimations } from "@/lib/anime";
import { roleJoue } from "@/lib/game";
import { problemStatus } from "@/lib/problem";

// Le lecteur, et la 3D avec lui, ne se télécharge qu'à l'ouverture de l'onglet.
const ReplayFaille = lazy(() => import("@/components/replay/replay-faille"));

/** Le numéro du sort Téléportation chez Riot. */
const TELEPORTATION = 12;

function EnChargement() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Chargement du replay</span>
      <Skeleton className="h-[120vw] w-full lg:h-[clamp(440px,100dvh-13.5rem,900px)]" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}

function SansReplay({ children }: { children: string }) {
  return (
    <div className="rounded-xl bg-plan px-6 py-14 text-center">
      <h2 className="titre text-4xl">Pas de replay pour cette game</h2>
      <p className="mx-auto mt-4 max-w-prose text-zinc-300">{children}</p>
    </div>
  );
}

/** L'onglet Replay, amené sous la barre d'onglets : la carte remplit l'écran, elle serait sinon cachée sous le grand en-tête. */
export function OngletReplay({ game }: { game: Schemas["GameRecapResponse"] }) {
  const haut = useRef<HTMLDivElement>(null);
  // Entre accolades : selon le navigateur, scrollIntoView renvoie une promesse, que React prendrait pour un nettoyage.
  useEffect(() => {
    void haut.current?.scrollIntoView?.({ behavior: reduireLesAnimations() ? "auto" : "smooth" });
  }, []);
  return (
    <div ref={haut} className="scroll-mt-34">
      <Contenu game={game} />
    </div>
  );
}

/** Les dix joueurs sur la carte, du début à la fin, ou pourquoi il n'y a rien à rejouer. */
function Contenu({ game }: { game: Schemas["GameRecapResponse"] }) {
  const { data: replay, error, isPending, refetch } = $api.useQuery("get", "/games/{id}/replay", { params: { path: { id: game.id } } }, { retry: false, staleTime: Infinity });
  const [roles, teleporteurs] = useMemo(() => {
    const participants = [...game.teamA, ...game.teamB];
    const joueurs = (replay?.joueurs ?? []).map((j) => ({ numero: j.joueur, fiche: participants.find((p) => p.playerId === j.playerId) }));
    return [
      Object.fromEntries(joueurs.map(({ numero, fiche }) => [numero, fiche ? roleJoue(fiche) : null])),
      Object.fromEntries(
        joueurs.map(({ numero, fiche }) => {
          const { spell1Id, spell2Id } = fiche?.details ?? {};
          return [numero, spell1Id == null || spell2Id == null ? null : [spell1Id, spell2Id].includes(TELEPORTATION)];
        }),
      ),
    ];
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
      <ReplayFaille replay={replay} roles={roles} teleporteurs={teleporteurs} />
    </Suspense>
  );
}

import { createFileRoute, useRouter } from "@tanstack/react-router";
import { $api } from "@/api/client";
import { FichePublique } from "@/components/fiche-joueur";
import { Page } from "@/components/page";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { BoutonRetour } from "@/components/retour";

export const Route = createFileRoute("/_connecte/joueurs/$playerId")({
  component: FicheJoueur,
});

function FicheJoueur() {
  const { playerId } = Route.useParams();
  const router = useRouter();
  const retour = () => (router.history.canGoBack() ? router.history.back() : router.navigate({ to: "/joueurs" }));
  const player = $api.useQuery("get", "/players/{playerId}", { params: { path: { playerId: Number(playerId) } } });

  return (
    <>
      <div className="relative z-10 mx-auto h-16 max-w-7xl px-3 pt-4 sm:px-6">
        <BoutonRetour onClick={retour}>Retour</BoutonRetour>
      </div>
      {player.isPending ? (
        <Page><LoadingRows /></Page>
      ) : player.isError ? (
        <Page><ErrorAlert error={player.error} /></Page>
      ) : (
        <FichePublique key={playerId} player={player.data} />
      )}
    </>
  );
}

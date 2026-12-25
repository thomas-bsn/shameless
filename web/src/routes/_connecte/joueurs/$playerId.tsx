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
      <div className="absolute top-19 left-4 z-31 sm:top-21 sm:left-[4vw]">
        <BoutonRetour onClick={retour}>Retour</BoutonRetour>
      </div>
      {player.isPending ? (
        <Page className="pt-24"><LoadingRows /></Page>
      ) : player.isError ? (
        <Page className="pt-24"><ErrorAlert error={player.error} /></Page>
      ) : (
        <FichePublique key={playerId} player={player.data} />
      )}
    </>
  );
}

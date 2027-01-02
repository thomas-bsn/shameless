import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CrownIcon, ListIcon, SearchIcon, UserPlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { $api } from "@/api/client";
import { AddPlayerDialog } from "@/components/add-player-dialog";
import { EscalierDesJoueurs } from "@/components/escalier-des-joueurs";
import { Crottin } from "@/components/grosse-merde";
import { ListeDesJoueurs } from "@/components/liste-des-joueurs";
import { Page } from "@/components/page";
import { Halls, Victoires } from "@/components/podiums-des-joueurs";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Seg } from "@/components/seg";
import { TierListSoloQ } from "@/components/tier-list-soloq";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { anime } from "@/lib/anime";
import { useConnecte } from "@/lib/session";
import { cn } from "@/lib/utils";

const VUES = ["cost", "soloq", "victoires", "honte", "liste"] as const;
type Vue = (typeof VUES)[number];

export const Route = createFileRoute("/_connecte/joueurs/")({
  validateSearch: (search: Record<string, unknown>): { vue?: Vue } => {
    const vue = VUES.find((v) => v === search.vue && v !== "cost");
    return vue ? { vue } : {};
  },
  component: Joueurs,
});

function Joueurs() {
  const { vue = "cost" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const players = $api.useQuery("get", "/players");
  // Le classement et le Hall complètent les joueurs ; sur l'escalier et la liste, leur absence ne bloque rien.
  const classement = $api.useQuery("get", "/classements/5v5");
  const hall = $api.useQuery("get", "/hall-de-la-honte");
  const mvps = $api.useQuery("get", "/hall-des-mvp", {}, { enabled: vue === "honte" });
  const [recherche, setRecherche] = useState("");
  const [ajout, setAjout] = useState(false);
  const [palier, setPalier] = useState("");
  const connecte = useConnecte();

  const victoires = useMemo(
    () => new Map((classement.data?.joueurs ?? []).flatMap((l) => (l.winrate === null ? [] : [[l.playerId, l.winrate] as const]))),
    [classement.data],
  );
  const hontes = useMemo(() => new Map((hall.data?.joueurs ?? []).map((l) => [l.playerId, l.dofd] as const)), [hall.data]);
  const aller = (suivante: Vue, sur = "") => {
    setPalier(sur);
    anime(() => void navigate({ search: suivante === "cost" ? {} : { vue: suivante } }));
  };
  const enImages = vue === "cost" || vue === "soloq";
  const source = vue === "victoires" ? classement : vue === "honte" ? (hall.isSuccess ? mvps : hall) : players;

  return (
    <div className={cn("relative flex min-h-[calc(100vh-64px)] flex-col overflow-hidden", vue === "cost" && "scene")}>
      <h1 className="sr-only">Joueurs</h1>
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-3 pt-3 sm:px-6">
        <Seg
          label="Classer par"
          valeur={vue}
          onChange={(v) => aller(v)}
          options={[
            ["cost", "Cost"],
            ["soloq", "SoloQ"],
            ["victoires", "Victoires"],
            [
              "honte",
              <>
                <CrownIcon aria-hidden className="size-5 fill-or text-or" />
                MVP et Honte
                <Crottin className="size-5" />
              </>,
            ],
            [
              "liste",
              <>
                <ListIcon className="size-4.5" />
                {players.data ? `Les ${players.data.length} joueurs` : "Tous"}
              </>,
            ],
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {enImages && (
            <div className="relative">
              <SearchIcon aria-hidden className="pointer-events-none absolute top-3 left-3.5 size-5 text-doux" />
              <Input
                type="search"
                aria-label="Chercher un joueur"
                placeholder="Chercher un joueur"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                className="w-52 pl-11"
              />
            </div>
          )}
          {connecte ? (
            <Button variant="outline" onClick={() => setAjout(true)}>
              <UserPlusIcon />
              Ajouter un joueur
            </Button>
          ) : (
            <Button variant="outline" asChild>
              <Link to="/connexion" search={{ redirect: "/joueurs" }}>
                <UserPlusIcon />
                Ajouter un joueur
              </Link>
            </Button>
          )}
        </div>
      </div>
      {source.isPending ? (
        <Page><LoadingRows /></Page>
      ) : source.isError ? (
        <Page><ErrorAlert error={source.error} /></Page>
      ) : enImages ? (
        players.data!.length === 0 ? (
          <Page><p className="titre text-5xl">Aucun joueur pour l'instant</p></Page>
        ) : vue === "soloq" ? (
          <TierListSoloQ joueurs={players.data!} recherche={recherche} />
        ) : (
          <EscalierDesJoueurs joueurs={players.data!} recherche={recherche} victoires={victoires} hontes={hontes} onReste={(p) => aller("liste", p)} />
        )
      ) : (
        <Page className="pt-5">
          {vue === "victoires" && <Victoires lignes={classement.data!.joueurs} />}
          {vue === "honte" && <Halls mvps={mvps.data!.joueurs} hontes={hall.data!.joueurs} />}
          {vue === "liste" && <ListeDesJoueurs key={palier} joueurs={players.data!} victoires={victoires} hontes={hontes} palierDeDepart={palier} />}
        </Page>
      )}
      <AddPlayerDialog open={ajout} onOpenChange={setAjout} />
    </div>
  );
}

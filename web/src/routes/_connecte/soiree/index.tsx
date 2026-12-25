import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleHelpIcon, DoorClosedIcon, PlayIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { BoutonDiscord } from "@/components/accueil-visiteur";
import { Affiche, victoiresPourGagner } from "@/components/affiche";
import { Confirmer } from "@/components/confirmer";
import { useFond } from "@/components/fond";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { Page } from "@/components/page";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { type Repere, ReperesDeSoiree } from "@/components/reperes-de-soiree";
import { roleLabels } from "@/components/team-card";
import { Button } from "@/components/ui/button";
import { guideVu } from "@/lib/guide-vu";
import { parRole, pickerProgress, pickerStep } from "@/lib/picker";
import { avecRolesJoues, outcomeLabel } from "@/lib/series";
import { Poro, Poudreuse } from "@/components/noel";
import { Lanternes } from "@/components/ramadan";
import { estNoel, estRamadan } from "@/lib/images-de-champion";
import { useConnecte } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_connecte/soiree/")({
  component: SoireePage,
});

type Series = Schemas["SeriesResponse"];

function SoireePage() {
  const queryClient = useQueryClient();
  const open = $api.useQuery("get", "/soirees/open");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["get", "/soirees/open"] });
  const fermer = $api.useMutation("post", "/soirees/{id}/close", { onSuccess: refresh });
  const [confirmation, setConfirmation] = useState(false);
  const connecte = useConnecte();

  if (open.isPending) return <Page><LoadingRows /></Page>;
  if (open.isError) return <Page><ErrorAlert error={open.error} /></Page>;

  const soiree = open.data.soiree;
  if (!soiree) return <SoireeFermee onOuverte={refresh} />;

  return (
    <>
      <SoireeEnCours
        soiree={soiree}
        action={connecte && (
          <Button variant="ghost" className="text-rouge hover:text-rouge" disabled={fermer.isPending} onClick={() => setConfirmation(true)}>
            <DoorClosedIcon />
            <span className="max-sm:sr-only">Fermer la soirée</span>
          </Button>
        )}
      />
      {fermer.isError && <Page><ErrorAlert error={fermer.error} /></Page>}
      {confirmation && (
        <Confirmer
          titre="Fermer la soirée ?"
          texte="Les séries en cours resteront telles quelles."
          bouton="Fermer la soirée"
          onNon={() => setConfirmation(false)}
          onOui={() => {
            setConfirmation(false);
            fermer.mutate({ params: { path: { id: soiree.id } } });
          }}
        />
      )}
    </>
  );
}

/** Personne ne joue encore : l'invitation à ouvrir la soirée, sur les Clips de l'Instance. */
function SoireeFermee({ onOuverte }: { onOuverte: () => Promise<void> }) {
  const { fond, carte } = useFond();
  const connecte = useConnecte();
  const ouvrir = $api.useMutation("post", "/soirees", { onSuccess: onOuverte });

  return (
    <section className="scene relative flex min-h-[calc(100vh-64px)] flex-col justify-end overflow-hidden">
      {fond}
      {estRamadan() ? <Lanternes /> : <div className="absolute inset-0 bg-linear-to-t from-fond to-transparent to-50%" />}
      <div className="relative mx-auto flex w-full max-w-7xl flex-wrap items-end justify-between gap-10 px-4 pt-10 pb-20 sm:px-6">
        <div className="flex flex-col gap-6">
          {estNoel() && <Poudreuse />}
          <h1 data-neige className="titre text-[clamp(64px,10vw,150px)]">
            {estNoel() || estRamadan() ? "Une game" : "On joue"}
            <br />
            {estNoel() ? "avant la bûche ?" : estRamadan() ? "après l'iftar ?" : "ce soir ?"}
          </h1>
          {estNoel() && <Poro className="relative z-10 -mb-9 ml-52 w-24 max-sm:ml-40" />}
          {ouvrir.isError && <ErrorAlert error={ouvrir.error} />}
          <div className="flex flex-wrap gap-3">
            {connecte ? (
              <Button data-neige size="lg" disabled={ouvrir.isPending} onClick={() => ouvrir.mutate({})}>
                <PlayIcon className="fill-current" />
                Ouvrir une soirée
              </Button>
            ) : (
              <BoutonDiscord retour="/soiree" />
            )}
            {!guideVu() && (
              <Button data-neige asChild size="lg" variant="outline">
                <Link to="/tutoriel">
                  <CircleHelpIcon />
                  Première fois ici ?
                </Link>
              </Button>
            )}
          </div>
          <p className="text-zinc-200">{connecte ? "Elle se ferme à la main, ou toute seule après un moment sans game." : "Connecte-toi pour ouvrir une soirée."}</p>
        </div>
        {carte}
      </div>
    </section>
  );
}

function SoireeEnCours({ soiree, action }: { soiree: Schemas["SoireeResponse"]; action: React.ReactNode }) {
  const series = $api.useQuery("get", "/soirees/{id}/series", { params: { path: { id: soiree.id } } });
  const liste = series.data?.series ?? [];
  const indexEnCours = liste.findLastIndex((s) => s.outcome === "EnCours");
  const enCours = liste[indexEnCours];
  const picker = soiree.picker;
  const repere: Repere = enCours
    ? enCours.games.some((g) => g.status === "pending")
      ? "jeu"
      : "capitaines"
    : picker && pickerStep(picker) !== "selection"
      ? "equipes"
      : "joueurs";

  return (
    <>
      <ReperesDeSoiree actuel={repere} action={action} />
      {series.isPending ? (
        <Page><LoadingRows /></Page>
      ) : series.isError ? (
        <Page><ErrorAlert error={series.error} /></Page>
      ) : (
        <>
          {enCours && <SerieEnCours series={enCours} index={indexEnCours + 1} />}
          <Page className="flex flex-col gap-10">
            <ProchaineSerie picker={picker} seule={!enCours} />
            {liste.length > 0 && <Deroule series={liste} indexEnCours={indexEnCours} />}
          </Page>
        </>
      )}
    </>
  );
}

/** La Série en cours : ses deux Équipes en affiche, et le chemin vers la game ou la préparation. */
function SerieEnCours({ series, index }: { series: Series; index: number }) {
  const gameIndex = series.games.findIndex((g) => g.status === "pending");
  const pending = series.games[gameIndex];
  const connecte = useConnecte();
  const params = { seriesId: String(series.seriesId) };
  const lames = (equipe: "A" | "B") =>
    parRole(avecRolesJoues(equipe === "A" ? series.teamA : series.teamB, series.games, equipe)).map((p) => ({
      playerId: p.playerId,
      prenom: p.prenom,
      sous: p.role && (
        <>
          <span aria-hidden><IconeRole role={p.role} className="size-4" /></span>
          {roleLabels[p.role]}
        </>
      ),
    }));

  return (
    <section aria-label="Série en cours">
      <Affiche
        equipes={{ A: lames("A"), B: lames("B") }}
        score={[series.teamAWins, series.teamBWins]}
        manches={victoiresPourGagner(series.format)}
        bleu={pending ? (pending.teamASide === "blue" ? "A" : "B") : undefined}
        legende={
          <>
            <span className="flex items-center justify-center gap-2 font-semibold">
              <span aria-hidden className="pouls size-2.5 rounded-full bg-rouge" />
              Série {index}
            </span>
            <span className="block">BO{series.format}</span>
            {series.fearless && <span className="block">Fearless</span>}
          </>
        }
      />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-3 pt-5 sm:px-6">
        <p className="titre text-3xl">{pending ? `Game ${gameIndex + 1} en cours` : `La game ${series.games.length + 1} se prépare`}</p>
        <div className="flex flex-wrap gap-2">
          {connecte && (
            <Button asChild variant="outline">
              <Link to="/series/$seriesId/organisateur" params={params}>Piloter la série</Link>
            </Button>
          )}
          {(pending || connecte) && (
            <Button asChild>
              {pending ? (
                <Link to="/games/$gameId" params={{ gameId: String(pending.id) }}>Voir la game {gameIndex + 1}</Link>
              ) : (
                <Link to="/series/$seriesId/preparation" params={params}>Liens</Link>
              )}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

/** Former les Équipes de la Série suivante, ou reprendre là où on en était. */
function ProchaineSerie({ picker, seule }: { picker: Schemas["PickerResponse"] | null; seule: boolean }) {
  const connecte = useConnecte();
  return (
    <section aria-label="Prochaine série" className={cn("flex flex-wrap items-end justify-between gap-5", !seule && "rounded-xl bg-plan p-5")}>
      <div>
        <h1 className={cn("titre", seule ? "text-[clamp(56px,8vw,110px)]" : "text-4xl")}>{seule ? "Qui joue ?" : "La série d'après"}</h1>
        <p className="mt-2 text-lg text-zinc-300">{picker ? `Déjà commencé : ${pickerProgress(picker)}.` : connecte ? "Choisis dix joueurs, puis fais les équipes." : "Les équipes ne sont pas encore faites."}</p>
      </div>
      {connecte && <Button asChild size={seule ? "lg" : "default"}>
        <Link to="/soiree/picker">
          <UsersIcon />
          {picker ? "Reprendre les équipes" : "Former les équipes"}
        </Link>
      </Button>}
    </section>
  );
}

function Deroule({ series, indexEnCours }: { series: Series[]; indexEnCours: number }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="titre text-4xl">Déroulé de la soirée</h2>
      <ol aria-label="Déroulé de la soirée" className="grid gap-2 md:grid-cols-2">
        {series.map((s, i) => (
          <li key={s.seriesId} aria-current={i === indexEnCours ? "step" : undefined}>
            <Link
              to="/series/$seriesId"
              params={{ seriesId: String(s.seriesId) }}
              className={cn("flex min-h-18 items-center gap-4 rounded-xl bg-plan px-5 py-3 hover:bg-plan2", i === indexEnCours && "ring-2 ring-white")}
            >
              <span className="flex-1">
                <span className="titre block text-3xl">Série {i + 1}</span>
                <span className="text-doux">BO{s.format}, {outcomeLabel(s).toLowerCase()}</span>
              </span>
              <span className="titre text-5xl">
                {s.teamAWins} – {s.teamBWins}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

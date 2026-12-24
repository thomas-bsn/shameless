import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckIcon, CopyIcon, EyeIcon, Link2Icon, type LucideIcon, OctagonXIcon, RadioIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Confirmer } from "@/components/confirmer";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { EtatCapitaine } from "@/components/preparation-de-serie";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { RapportEnRevuePanel } from "@/components/rapport-en-revue-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { anime } from "@/lib/anime";
import { dateHeureLabel } from "@/lib/dates";
import { lienCapitaineUrl, lienSpectateurUrl } from "@/lib/liens";
import { cn } from "@/lib/utils";
import { useATraiter } from "./use-a-traiter";

const POLLING_LIENS_MS = 3000;
const POLLING_COMPANION_MS = 10_000;
const equipes = ["A", "B"] as const;

type Series = Schemas["SeriesResponse"];
type GameEnAttente = Schemas["PendingGameResponse"];

/** Recharge ce que l'onglet affiche une fois une action passée. */
function useRelireMaintenant() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["get", "/games/pending"] }),
      queryClient.invalidateQueries({ queryKey: ["get", "/series/active"] }),
    ]);
}

/** Ce qui attend un Administrateur, en grand, puis les Séries en cours et les Companions connectés. */
export function Maintenant() {
  return (
    <div className="flex flex-col gap-10">
      <ATraiter />
      <CompanionsConnectes />
    </div>
  );
}

function ATraiter() {
  const { games, series, rapports, total, isPending, error } = useATraiter();
  const relire = useRelireMaintenant();
  const [regle, setRegle] = useState<{ gameId: number; equipe: string } | null>(null);

  if (error) return <ErrorAlert error={error} />;
  if (isPending) return <LoadingRows />;

  return (
    <>
      <section aria-label="À traiter" className="flex flex-col gap-3">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
          <h2 className="titre text-4xl">{total > 0 ? `${total} chose${total > 1 ? "s" : ""} à régler` : "Rien à traiter"}</h2>
          {regle && (
            <p role="status" className="flex flex-wrap items-center gap-2">
              <CheckIcon aria-hidden className="size-5 text-vert" />
              Victoire de l'Équipe {regle.equipe} enregistrée.
              <Link to="/games/$gameId" params={{ gameId: String(regle.gameId) }} className="underline underline-offset-4">
                Voir ou corriger la game
              </Link>
            </p>
          )}
        </div>
        {total === 0 && (
          <div className="flex items-center gap-5 rounded-xl bg-plan p-6">
            <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-vert text-black">
              <CheckIcon aria-hidden className="size-9" strokeWidth={3} />
            </span>
            <p className="text-lg">Chaque game terminée a un résultat, aucun rapport n'attend.</p>
          </div>
        )}
        {rapports.map(({ revue, numero, seriesId }) => (
          <div key={revue.id} className="flex flex-col gap-2">
            <p className="text-doux">Série {seriesId}</p>
            <RapportEnRevuePanel revue={revue} numero={numero} onDecided={relire} />
          </div>
        ))}
        {games.map((game) => (
          <GameSansResultat
            key={game.id}
            game={game}
            enCours={series.some((s) => s.seriesId === game.seriesId)}
            onRegle={(equipe) => anime(() => setRegle({ gameId: game.id, equipe }))}
          />
        ))}
      </section>

      <section aria-labelledby="series-en-cours" className="flex flex-col gap-3">
        <h2 id="series-en-cours" className="titre text-4xl">
          {series.length > 1 ? "Les séries en cours" : "La série en cours"}
        </h2>
        {series.length === 0 && <p className="rounded-xl bg-plan p-6 text-doux">Aucune série en cours.</p>}
        {series.map((s) => (
          <SerieEnCours key={s.seriesId} series={s} />
        ))}
      </section>
    </>
  );
}

/** « Qui a gagné ? » : on clique sur le camp vainqueur. */
function GameSansResultat({ game, enCours, onRegle }: { game: GameEnAttente; enCours: boolean; onRegle: (equipe: string) => void }) {
  const relire = useRelireMaintenant();
  const resultat = $api.useMutation("put", "/games/{id}/result", {
    onSuccess: async (_, { body }) => {
      onRegle(body.winner);
      await relire();
    },
  });

  return (
    <div className="flex flex-col gap-2">
      <article aria-label={`Game ${game.id} sans résultat`} className="affaire">
        {equipes.map((equipe) => {
          const joueurs = game.participants.filter((p) => p.equipe === equipe);
          const rouge = joueurs[0] ? joueurs[0].side.toLowerCase() === "red" : equipe === "B";
          return (
            <button
              key={equipe}
              type="button"
              aria-label={`Victoire Équipe ${equipe}`}
              disabled={resultat.isPending}
              onClick={() => resultat.mutate({ params: { path: { id: game.id } }, body: { winner: equipe } })}
              className={cn("cote-affaire choix", rouge ? "rouge" : "bleu")}
            >
              <span className="cinq">
                {joueurs.map((p) => (
                  <span key={p.playerId} className="relative">
                    <PortraitJoueur playerId={p.playerId} prenom={p.prenom} />
                  </span>
                ))}
              </span>
              <span className="bas">
                <strong className="titre">Équipe {equipe}</strong>
                <span className="hidden sm:block">{joueurs.map((p) => p.prenom).join(", ")}</span>
              </span>
            </button>
          );
        })}
        <div className="pied-affaire">
          <p>
            <strong className="titre block text-3xl">
              {game.seriesId !== null && `Série ${game.seriesId}, `}Game {game.id} : qui a gagné ?
            </strong>
            <span className="text-zinc-200">
              {enCours
                ? `Lancée ${dateHeureLabel(game.playedAt)}. Le Companion envoie le résultat à la fin ; sinon, saisis-le ici.`
                : `Lancée ${dateHeureLabel(game.playedAt)}, aucun résultat reçu.`}
            </span>
          </p>
          <span className="text-zinc-200">Clique sur l'équipe gagnante</span>
        </div>
      </article>
      {resultat.isError && <ErrorAlert error={resultat.error} />}
    </div>
  );
}

/** Une Série en cours : les deux Capitaines, le score, ce qu'il faut copier pour dépanner et l'interruption. */
function SerieEnCours({ series }: { series: Series }) {
  const relire = useRelireMaintenant();
  const [demande, setDemande] = useState(false);
  const params = { params: { path: { id: series.seriesId } } };
  const liens = $api.useQuery("get", "/series/{id}/liens", params, { refetchInterval: POLLING_LIENS_MS });
  const code = $api.useQuery("get", "/series/{id}/code-companion", params);
  const arret = $api.useMutation("post", "/series/{id}/stop", { onSuccess: relire });

  const capitaine = (equipe: "A" | "B") =>
    (equipe === "A" ? series.teamA : series.teamB).find((p) => p.playerId === (equipe === "A" ? series.capitaineA : series.capitaineB));

  return (
    <article aria-label={`Série ${series.seriesId}`} className="overflow-hidden rounded-xl bg-plan">
      <div className="serie-admin scene">
        {equipes.map((equipe) => {
          const joueur = capitaine(equipe);
          return (
            <div key={equipe} className={cn(equipe === "B" && "droite")}>
              <PortraitJoueur large playerId={joueur?.playerId} prenom={joueur?.prenom ?? "?"} />
              <p>
                <span className="font-semibold">Équipe {equipe}</span>
                <strong className="titre">{joueur?.prenom ?? "Sans capitaine"}</strong>
              </p>
            </div>
          );
        })}
        <p className="score">
          <span className="titre">
            {series.teamAWins} – {series.teamBWins}
          </span>
          <span>
            Série {series.seriesId}, BO{series.format}
          </span>
        </p>
      </div>
      {liens.data && (
        <div className="grid gap-3 px-4 pt-4 sm:grid-cols-2">
          <EtatCapitaine equipe="A" rejointLe={liens.data.capitaineARejointLe} pretLe={liens.data.capitaineAPretLe} />
          <div className="sm:[&>div]:justify-end">
            <EtatCapitaine equipe="B" rejointLe={liens.data.capitaineBRejointLe} pretLe={liens.data.capitaineBPretLe} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 p-4">
        {liens.data &&
          equipes.map((equipe) => (
            <BoutonCopier
              key={equipe}
              icone={Link2Icon}
              nom={`Lien capitaine de l'Équipe ${equipe}`}
              valeur={lienCapitaineUrl(equipe === "A" ? liens.data.lienCapitaineA : liens.data.lienCapitaineB)}
            />
          ))}
        {liens.data && <BoutonCopier icone={EyeIcon} nom="Lien spectateur" valeur={lienSpectateurUrl(liens.data.lienSpectateur)} />}
        {code.data && <BoutonCopier icone={CopyIcon} nom="Code Companion" valeur={code.data.code} />}
        {series.fearless && <Badge variant="outline">Fearless</Badge>}
        <Button variant="ghost" className="text-rouge lg:ml-auto" disabled={arret.isPending} onClick={() => setDemande(true)}>
          <OctagonXIcon />
          Interrompre la série
        </Button>
      </div>
      {[liens, code, arret].map((q, i) => q.isError && <ErrorAlert key={i} error={q.error} />)}
      {demande && (
        <Confirmer
          titre={`Interrompre la série ${series.seriesId} ?`}
          texte="Les games jouées restent enregistrées et la game en attente est supprimée. Sans aucune game jouée, la série est annulée et effacée."
          bouton="Interrompre"
          onNon={() => setDemande(false)}
          onOui={() => {
            setDemande(false);
            arret.mutate(params);
          }}
        />
      )}
    </article>
  );
}

/** Copie une valeur sans l'afficher : les liens et le code sont des secrets. */
function BoutonCopier({ nom, valeur, icone: Icone }: { nom: string; valeur: string; icone: LucideIcon }) {
  const [copie, setCopie] = useState(false);
  const copier = async () => {
    await navigator.clipboard.writeText(valeur);
    setCopie(true);
    window.setTimeout(() => setCopie(false), 2000);
  };
  return (
    <Button variant="outline" title={`Copier : ${nom}`} onClick={() => void copier()}>
      {copie ? <CheckIcon className="text-vert" /> : <Icone />}
      {copie ? "Copié" : nom}
    </Button>
  );
}

/**
 * Les Companions connectés à l'API : leur Joueur (retrouvé par PUUID), leur Série et « vu il y a X s ».
 * Un Companion est connecté tant que son dernier signal date de moins de 90 s ; la liste se rafraîchit seule.
 */
function CompanionsConnectes() {
  const connectes = $api.useQuery("get", "/companion/connectes", undefined, { refetchInterval: POLLING_COMPANION_MS });
  return (
    <section aria-labelledby="companion-connecte" className="flex flex-col gap-3">
      <h2 id="companion-connecte" className="titre flex items-center gap-3 text-4xl">
        <RadioIcon aria-hidden className="size-7" />
        Companion connecté
      </h2>
      {connectes.isPending ? (
        <LoadingRows />
      ) : connectes.isError ? (
        <ErrorAlert error={connectes.error} />
      ) : connectes.data.length === 0 ? (
        <p className="rounded-xl bg-plan p-6 text-doux">Aucun Companion détecté.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {connectes.data.map((c, i) => (
            <li key={`${c.seriesId}-${c.joueur?.id ?? `inconnu-${i}`}`} className="flex items-center gap-2.5 rounded-xl bg-plan px-4 py-3">
              <span aria-hidden className="pouls size-2.5 rounded-full bg-vert" />
              <span className="font-semibold">{c.joueur?.prenom ?? "Joueur inconnu"}</span>
              <span className="text-doux">Série {c.seriesId}</span>
              <span className="text-doux">vu il y a {c.vuIlYASecondes} s</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

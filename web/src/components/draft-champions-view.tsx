import { useQueryClient } from "@tanstack/react-query";
import { HistoryIcon, PauseIcon, PlayIcon, RotateCcwIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Marque } from "@/components/app-shell";
import { BoutonDuChat, ChatDeLaDraft, useChatDeLaDraft } from "@/components/draft-champions-chat";
import { VotesDeLaDraft, voteEnCours } from "@/components/draft-champions-votes";
import { IconeRole, type Role } from "@/components/icones-de-jeu/icone-role";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { TeamCard } from "@/components/team-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  championsPris,
  filtrerChampions,
  formaterDecompte,
  libelleTour,
  peutJouer,
  secondesRestantes,
  type TourDeLaDraft,
  toursDeLaDraft,
  type Voie,
  VOIES,
} from "@/lib/draft-champions";
import { POLLING_DRAFT_MS, useChampions } from "@/lib/draft-champions-queries";
import { useSonsDeLaDraft } from "@/lib/draft-sons";
import { splashUrl } from "@/lib/images-de-champion";
import { problemStatus } from "@/lib/problem";
import { cn } from "@/lib/utils";

type Draft = Schemas["DraftChampionsResponse"];
type Champion = Schemas["ChampionResponse"];
type Portee = Schemas["PorteeLien"];

/** Revalidation du lien : un lien renouvelé est refusé dès le prochain appel. */
const POLLING_LIEN_MS = 5000;

/**
 * La Draft de champions ouverte par un lien d'accès (ADR 0010), sans connexion. Un Lien capitaine
 * permet de bannir et de choisir les champions de son Équipe quand c'est son tour ; en lecture seule
 * sinon. Suit la dernière Draft de la Série : la game suivante remplace la précédente dès son ouverture.
 */
export function DraftParLien({
  lien,
  portee,
}: {
  lien: string;
  portee: Portee;
}) {
  const path = { params: { path: { lien } } };
  const acces = $api.useQuery("get", "/liens/{lien}", path, {
    refetchInterval: POLLING_LIEN_MS,
    retry: false,
  });
  const draft = $api.useQuery("get", "/liens/{lien}/draft-champions", path, {
    refetchInterval: POLLING_DRAFT_MS,
    retry: false,
    enabled: acces.isSuccess,
  });
  const champions = useChampions();
  const queryClient = useQueryClient();
  const jouer = $api.useMutation(
    "post",
    "/liens/{lien}/draft-champions/actions",
    {
      onSuccess: (data) =>
        queryClient.setQueryData(
          ["get", "/liens/{lien}/draft-champions", path],
          data,
        ),
      onSettled: () =>
        queryClient.invalidateQueries({
          queryKey: ["get", "/liens/{lien}/draft-champions"],
        }),
    },
  );

  const rafraichir = () => {
    queryClient.invalidateQueries({
      queryKey: ["get", "/liens/{lien}/draft-champions"],
    });
    queryClient.invalidateQueries({ queryKey: ["get", "/liens/{lien}"] });
  };
  const demanderReset = $api.useMutation(
    "post",
    "/liens/{lien}/draft-champions/reset",
    { onSettled: rafraichir },
  );
  const repondreReset = $api.useMutation(
    "post",
    "/liens/{lien}/draft-champions/reset/reponse",
    {
      onSettled: rafraichir,
    },
  );

  const surEtat = {
    onSuccess: (data: Draft) => queryClient.setQueryData(["get", "/liens/{lien}/draft-champions", path], data),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: ["get", "/liens/{lien}/draft-champions"],
      }),
  };
  const pause = $api.useMutation("post", "/liens/{lien}/draft-champions/pause", surEtat);
  const acceptationPause = $api.useMutation("post", "/liens/{lien}/draft-champions/pause/acceptation", surEtat);
  const refusPause = $api.useMutation("post", "/liens/{lien}/draft-champions/pause/refus", surEtat);
  const reprise = $api.useMutation("post", "/liens/{lien}/draft-champions/reprise", surEtat);
  const acceptation = $api.useMutation("post", "/liens/{lien}/draft-champions/reprise/acceptation", surEtat);
  const refus = $api.useMutation("post", "/liens/{lien}/draft-champions/reprise/refus", surEtat);

  const pret = $api.useMutation("put", "/liens/{lien}/pret", {
    onSuccess: (data) =>
      queryClient.setQueryData(["get", "/liens/{lien}", path], data),
  });

  const draftOuverte =
    draft.isError && problemStatus(draft.error) === 404
      ? null
      : draft.data;
  const equipeDuLien =
    portee === "Capitaine" && acces.data?.portee === "Capitaine"
      ? acces.data.equipe
      : null;
  const sons = useSonsDeLaDraft(draftOuverte, equipeDuLien);
  const maintenant = useMaintenant(1000);
  const chat = useChatDeLaDraft(lien, draftOuverte != null && !draftOuverte.terminee);

  if (acces.isError)
    return <Attente titre="Draft">{problemStatus(acces.error) === 404 ? <LienInvalide /> : <ErrorAlert error={acces.error} />}</Attente>;
  if (acces.isPending || draft.isPending) return <Attente titre="Draft"><LoadingRows /></Attente>;

  // Un Lien spectateur sur la page capitaine ne donne aucune action.
  const equipe = equipeDuLien;
  const badge = equipe ? `Tu es le capitaine de l'Équipe ${equipe}` : "En direct · lecture seule";

  // « Prêt » vaut pour chaque game de la Série : tant qu'elle est en cours et qu'aucune draft n'est ouverte
  // (la première, après un Reset, ou la suivante une fois la game terminée), le Capitaine peut se déclarer prêt.
  const pretCapitaine = equipe && acces.data.pretPossible && (
    <PretDuCapitaine
      pret={acces.data.pret}
      adversairePret={acces.data.adversairePret}
      enCours={pret.isPending}
      erreur={pret.isError ? pret.error : null}
      onChange={(valeur) => pret.mutate({ ...path, body: { pret: valeur } })}
    />
  );
  const son = <BoutonSon coupe={sons.coupe} basculer={sons.basculer} />;

  if (!draftOuverte) {
    return problemStatus(draft.error) === 404 ? (
      <Attente titre={equipe ? "Prêt pour la draft ?" : "Ça va commencer"} badge={badge} actions={son}>
        {draft.data && (
          <p role="status" className="surgit">
            <strong className="block">Draft remise à zéro</strong>
            Les bans, les picks et le chrono sont effacés.
          </p>
        )}
        <p>La Draft de champions n'est pas encore ouverte : elle démarre toute seule quand les deux Capitaines sont prêts.</p>
        {pretCapitaine}
      </Attente>
    ) : (
      <Attente titre="Draft" badge={badge}>
        <ErrorAlert error={draft.error} />
      </Attente>
    );
  }

  const enDirect = !draftOuverte.terminee;
  const reponses = [repondreReset, acceptationPause, refusPause, acceptation, refus];
  const demandes = [demanderReset, pause, reprise];
  const vote = voteEnCours(draftOuverte);
  const demande = {
    equipe,
    enCours: (vote !== null && Date.parse(vote.expireLe) > maintenant) || demandes.some((d) => d.isPending),
    erreur: demandes.find((d) => d.isError)?.error,
    onReset: () => demanderReset.mutate(path),
    onPause: () => pause.mutate(path),
    onReprise: () => reprise.mutate(path),
  };

  return (
    <DraftChampionsView
      plein
      avecChat={enDirect && chat.ouvert}
      draft={draftOuverte}
      champions={champions.data ?? []}
      equipe={equipe}
      spectateur={equipe === null}
      jeu={
        equipe && peutJouer(draftOuverte, equipe)
          ? {
              pending: jouer.isPending,
              error: jouer.isError ? jouer.error : null,
              onJouer: (tour, championId) => jouer.mutate({ ...path, body: { tour, championId } }),
            }
          : null
      }
      fin={pretCapitaine}
      entete={
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-4">
            <Marque />
            <p>
              <span className="block font-semibold">
                Série {draftOuverte.seriesId} · Game {draftOuverte.gameId}
                {draftOuverte.fearless && " · Fearless"}
              </span>
              <span className="text-sm text-zinc-300">{badge}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {equipe && enDirect && !draftOuverte.pause && <DemandesDuCapitaine draft={draftOuverte} demande={{ ...demande, equipe }} />}
            {son}
            {enDirect && !chat.ouvert && <BoutonDuChat chat={chat} />}
          </div>
        </header>
      }
      arret={
        <>
          {draftOuverte.pause && <EnPause draft={draftOuverte} pause={draftOuverte.pause} demande={equipe ? demande : null} />}
          <VotesDeLaDraft
            draft={draftOuverte}
            equipe={equipe}
            enCours={reponses.some((r) => r.isPending)}
            erreur={reponses.find((r) => r.isError)?.error}
            onRepondre={(genre, accepte) => {
              if (genre === "reset") repondreReset.mutate({ ...path, body: { accepte } });
              else if (genre === "pause") (accepte ? acceptationPause : refusPause).mutate(path);
              else (accepte ? acceptation : refus).mutate(path);
            }}
          />
          {enDirect && chat.ouvert && <ChatDeLaDraft lien={lien} chat={chat} />}
        </>
      }
    >
      {demande.erreur != null && !draftOuverte.pause && <ErrorAlert error={demande.erreur} />}
      {champions.isError && <ErrorAlert error={champions.error} />}
    </DraftChampionsView>
  );
}

/** La page d'un lien tant que la draft n'est pas ouverte : ce qu'on attend, et « Je suis prêt » pour un Capitaine. */
function Attente({ titre, badge, actions, children }: { titre: string; badge?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="scene relative flex min-h-screen flex-col overflow-hidden">
      <img src={splashUrl("Azir", 14)} alt="" className="zoom-lent absolute inset-0 size-full object-cover object-[50%_20%] opacity-45" />
      <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/70 to-fond/40" />
      <header className="relative flex items-center justify-between px-4 py-2">
        <Marque />
        {actions}
      </header>
      <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-5 px-4 pb-24 text-center text-lg">
        {badge && <p className="text-zinc-300">{badge}</p>}
        <h1 className="titre text-[clamp(52px,9vw,120px)]">{titre}</h1>
        {children}
      </div>
    </div>
  );
}

/** « Je suis prêt » : le Capitaine se met prêt, et peut se raviser tant que l'autre ne l'est pas. */
function PretDuCapitaine({
  pret,
  adversairePret,
  enCours,
  erreur,
  onChange,
}: {
  pret: boolean;
  adversairePret: boolean;
  enCours: boolean;
  erreur: unknown;
  onChange: (pret: boolean) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <Button size="lg" variant={pret ? "outline" : "default"} disabled={enCours} onClick={() => onChange(!pret)}>
        {pret ? "Je ne suis plus prêt" : "Je suis prêt"}
      </Button>
      <p role="status" className={adversairePret ? "text-vert" : "text-zinc-300"}>
        {adversairePret ? "L'autre Capitaine est prêt." : "L'autre Capitaine n'est pas encore prêt."}
      </p>
      {erreur != null && <ErrorAlert error={erreur} />}
    </div>
  );
}

interface Demande {
  equipe: string | null;
  /** Une demande attend sa réponse ou part : une seule à la fois. */
  enCours: boolean;
  erreur: unknown;
  onReset: () => void;
  onPause: () => void;
  onReprise: () => void;
}

/** Les demandes d'un Capitaine pendant la draft : une pause (une fois par Équipe) ou un Reset, avec l'accord de l'autre. */
function DemandesDuCapitaine({ draft, demande }: { draft: Draft; demande: Demande }) {
  const disponible = demande.equipe === "A" ? draft.pauseDisponibleA : draft.pauseDisponibleB;
  if (demande.enCours) return null;
  return (
    <>
      {disponible && (
        <Button variant="ghost" aria-label="Mettre en pause" onClick={demande.onPause}>
          <PauseIcon />
          Pause
        </Button>
      )}
      <Button variant="ghost" aria-label="Demander un Reset de la draft" onClick={demande.onReset}>
        <RotateCcwIcon />
        Reset
      </Button>
    </>
  );
}

function BoutonSon({ coupe, basculer }: { coupe: boolean; basculer: () => void }) {
  const Icone = coupe ? VolumeXIcon : Volume2Icon;
  const nom = coupe ? "Remettre le son" : "Couper le son";
  return (
    <Button variant="ghost" size="icon" aria-label={nom} title={nom} onClick={basculer}>
      <Icone className="size-5" />
    </Button>
  );
}

function LienInvalide() {
  return (
    <div role="alert" className="flex flex-col gap-2">
      <strong>Ce lien n'est pas valide</strong>
      <p>
        Il est inconnu, a été renouvelé par l'organisateur, ou le Lien spectateur n'est pas encore disponible. Demande le lien à jour à
        l'organisateur.
      </p>
    </div>
  );
}

/** Jouer le tour courant : le capitaine par son lien, ou l'organisateur à sa place une fois l'échéance atteinte. */
export interface JeuDuTour {
  pending: boolean;
  error: unknown;
  onJouer: (tour: number, championId: string) => void;
}

/** L'instant courant, rafraîchi régulièrement : temps restant et échéance du tour. */
export function useMaintenant(intervalleMs = 250): number {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), intervalleMs);
    return () => clearInterval(id);
  }, [intervalleMs]);
  return maintenant;
}

/**
 * La Draft de champions d'une game : le tour courant et son chrono, les bans et les picks de chaque côté et, avec un
 * `jeu`, le choix du champion. `plein` : la page entière d'un lien ; sinon, un cadre dans une page.
 */
export function DraftChampionsView({
  draft,
  champions,
  equipe,
  jeu,
  consigne,
  avecEquipes = true,
  spectateur = false,
  plein = false,
  avecChat = false,
  entete,
  arret,
  fin,
  children,
}: {
  draft: Draft;
  champions: Champion[];
  /** L'Équipe du Lien capitaine ; null pour le spectateur et l'organisateur. */
  equipe: string | null;
  /** Le tour courant peut être joué ici ; null en lecture seule. */
  jeu: JeuDuTour | null;
  /** Remplace la consigne du tour courant (« Au tour de l'Équipe A »). */
  consigne?: string;
  /** Affiche les Équipes et leurs rôles quand la Draft est terminée. */
  avecEquipes?: boolean;
  /** Vue en lecture seule du lien public : le tour annoncé en grand, sans grille de champions. */
  spectateur?: boolean;
  plein?: boolean;
  /** Le chat est ouvert à droite : la draft lui laisse sa place. */
  avecChat?: boolean;
  entete?: ReactNode;
  /** Ce qui reste en couleur quand la draft est en pause : la fenêtre de pause, les votes, le chat. */
  arret?: ReactNode;
  /** Sous la draft terminée : « Je suis prêt » pour la game suivante. */
  fin?: ReactNode;
  children?: ReactNode;
}) {
  const parId = useMemo(() => new Map(champions.map((c) => [c.id, c])), [champions]);
  const tours = toursDeLaDraft(draft);
  const tour = draft.terminee ? null : draft.tourCourant;
  // Le champion sélectionné ne vaut que pour le tour où on l'a cliqué.
  const [selection, setSelection] = useState<{ tour: number; id: string } | null>(null);
  const choisi = jeu && selection?.tour === tour?.numero ? selection!.id : null;
  const dernierPick = tours.findLast((t) => t.action === "pick" && t.championId)?.championId;
  const fond = choisi ?? dernierPick;
  const grille = tour !== null && (jeu !== null || equipe !== null);

  return (
    <div
      className={cn(
        "draft relative flex flex-col overflow-hidden bg-fond text-white",
        plein ? "min-h-screen" : "rounded-xl",
        avecChat && "xl:pr-72",
        draft.pause && "fige",
      )}
    >
      {fond && <img key={fond} src={splashUrl(fond)} alt="" className="croise absolute inset-0 size-full object-cover object-[50%_20%] opacity-45" />}
      <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/70 to-fond/50" />
      {entete}
      <EtatDuTour draft={draft} equipe={equipe} consigne={consigne} spectateur={spectateur} />
      {children && <div className="relative z-10 flex flex-col gap-2 px-4">{children}</div>}
      <div
        className={cn(
          "relative z-10 grid flex-1 gap-4 px-4 py-4 lg:grid-cols-[minmax(180px,1fr)_minmax(0,2.1fr)_minmax(180px,1fr)]",
          !plein && "lg:min-h-[560px]",
        )}
      >
        {(["blue", "red"] as const).map((side) => (
          <CoteDraft key={side} side={side} draft={draft} tours={tours} parId={parId} choisi={choisi} />
        ))}
        <section aria-label="Champions" className="flex min-w-0 flex-col gap-3 lg:order-2">
          {grille ? (
            <ChoixChampion
              key={tour.numero}
              draft={draft}
              champions={champions}
              jeu={jeu}
              choisi={choisi}
              onChoisir={(id) => setSelection({ tour: tour.numero, id })}
            />
          ) : (
            <Suivi draft={draft} tours={tours} parId={parId} />
          )}
          {!tour && fin}
        </section>
      </div>
      {avecEquipes && draft.terminee && (draft.teamA.length > 0 || draft.teamB.length > 0) && (
        <div className="relative z-10 grid gap-x-10 gap-y-4 px-4 pb-20 md:grid-cols-2">
          <TeamCard equipe="A" players={draft.teamA} capitaine={draft.capitaineA} />
          <TeamCard equipe="B" players={draft.teamB} capitaine={draft.capitaineB} />
        </div>
      )}
      {arret && <div className="arret contents">{arret}</div>}
    </div>
  );
}

/** Le tour en grand et son chrono, dont les deux barres se vident vers le centre. */
function EtatDuTour({ draft, equipe, consigne, spectateur }: { draft: Draft; equipe: string | null; consigne?: string; spectateur: boolean }) {
  const maintenant = useMaintenant();
  const tour = draft.tourCourant;
  if (draft.terminee || !tour) {
    return (
      <div role="status" className="relative z-10 px-4 pt-4 text-center">
        <p className="titre text-[clamp(38px,5vw,68px)]">Draft terminée</p>
      </div>
    );
  }

  const aToi = equipe !== null && tour.equipe === equipe;
  const ban = tour.action === "ban";
  // En pause, l'échéance n'avance plus : le temps gelé est dans la fenêtre de pause.
  const secondes = draft.pause ? Math.ceil(draft.pause.tempsRestantTourMs / 1000) : secondesRestantes(tour, maintenant);
  const presse = secondes <= 10;
  const barre = (versLeCentre: boolean) => (
    <svg aria-hidden viewBox={`0 0 ${DUREE_TOUR_S} 1`} preserveAspectRatio="none" className={cn("h-1.5 flex-1 rounded-full bg-white/15", versLeCentre && "-scale-x-100")}>
      <rect
        width={Math.min(DUREE_TOUR_S, secondes)}
        height="1"
        className={cn("transition-[width] duration-1000 ease-linear", presse ? "fill-or" : tour.side === "blue" ? "fill-bleu" : "fill-rouge")}
      />
    </svg>
  );

  return (
    <div className="relative z-10 flex flex-col items-center px-4 pt-2 text-center">
      <h1 className="titre text-[clamp(38px,5vw,68px)]">
        {aToi ? `À toi de ${ban ? "bannir" : "choisir"}` : `L'Équipe ${tour.equipe} ${ban ? "bannit" : "choisit"}`}
      </h1>
      <p aria-label="Tour courant" className="text-sm text-zinc-300">
        Tour {tour.numero}/{draft.tours.length} · {libelleTour(draft.tours, tour.numero)}
      </p>
      <div className="mt-2 flex w-full max-w-xl items-center gap-3">
        {barre(true)}
        <span aria-label="Temps restant" className={cn("titre min-w-12 text-4xl", presse && "text-or")}>
          {secondes} s
        </span>
        {barre(false)}
      </div>
      {!draft.pause && !spectateur && (
        <p className="mt-1 text-sm text-zinc-300">{consigne ?? (aToi ? `Équipe ${tour.equipe}, c'est ton tour` : `Au tour de l'Équipe ${tour.equipe}`)}</p>
      )}
    </div>
  );
}

/** Un tour dure 60 s côté API : la longueur d'une barre pleine. */
const DUREE_TOUR_S = 60;

/** La draft est en pause : le temps du tour est gelé, la reprise automatique approche. Laisse passer les clics vers le chat. */
function EnPause({ draft, pause, demande }: { draft: Draft; pause: NonNullable<Draft["pause"]>; demande: Demande | null }) {
  const reprise = Math.max(0, Math.ceil((Date.parse(pause.finLe) - useMaintenant()) / 1000));
  return (
    <div className="croise pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
      <section
        aria-labelledby="draft-en-pause"
        className="surgit pointer-events-auto flex w-full max-w-md flex-col items-center gap-5 rounded-2xl bg-plan p-7 text-center shadow-2xl"
      >
        <h2 id="draft-en-pause" className="titre text-6xl">
          Draft en pause
        </h2>
        <div className="flex flex-col gap-1 text-zinc-300">
          <p>
            Demandée par l'Équipe {pause.parEquipe}. Il reste{" "}
            <span aria-label="Temps restant du tour" className="chiffre font-semibold text-white">
              {Math.ceil(pause.tempsRestantTourMs / 1000)} s
            </span>{" "}
            à l'Équipe {draft.tourCourant?.equipe}.
          </p>
          <p>
            Reprise automatique dans{" "}
            <span aria-label="Reprise automatique dans" className="chiffre font-semibold text-white">
              {formaterDecompte(reprise)}
            </span>
          </p>
        </div>
        {demande && (
          <div className="flex w-full flex-col gap-2">
            {!demande.enCours && (
              <>
                <Button size="lg" onClick={demande.onReprise}>
                  <PlayIcon />
                  Demander la reprise
                </Button>
                <Button variant="outline" aria-label="Demander un Reset de la draft" onClick={demande.onReset}>
                  <RotateCcwIcon />
                  Demander un reset
                </Button>
              </>
            )}
            {demande.erreur != null && <ErrorAlert error={demande.erreur} />}
            <p className="text-sm text-zinc-300">L'autre capitaine doit être d'accord.</p>
          </div>
        )}
      </section>
    </div>
  );
}

/** Les bans et les picks d'un côté, sous le nom de son Capitaine. */
function CoteDraft({
  side,
  draft,
  tours,
  parId,
  choisi,
}: {
  side: "blue" | "red";
  draft: Draft;
  tours: TourDeLaDraft[];
  parId: Map<string, Champion>;
  choisi: string | null;
}) {
  const equipe = side === "blue" ? draft.equipeBlue : draft.equipeRed;
  const [joueurs, capitaineId] = equipe === "A" ? [draft.teamA, draft.capitaineA] : [draft.teamB, draft.capitaineB];
  const capitaine = joueurs.find((p) => p.playerId === capitaineId)?.prenom;
  const droite = side === "red";
  const nom = (id: string) => parId.get(id)?.name ?? id;
  const de = (action: string) => tours.filter((t) => t.side === side && t.action === action);

  return (
    <section role="group" aria-label={`Équipe ${equipe}, ${side} side`} className={cn("flex min-w-0 flex-col gap-1.5", droite && "lg:order-3")}>
      <h2 className={cn("titre flex items-baseline gap-2 text-3xl", droite ? "text-rouge lg:flex-row-reverse" : "text-bleu")}>
        {capitaine ?? `Équipe ${equipe}`}
        {capitaine && <span className="font-sans text-sm font-normal tracking-normal text-zinc-300 normal-case">équipe {equipe}</span>}
      </h2>
      <ol aria-label="Bans" className={cn("flex gap-1.5", droite && "lg:justify-end")}>
        {de("ban").map((t) => (
          <li
            key={t.numero}
            title={t.championId ? `${t.libelle} : ${nom(t.championId)}` : t.libelle}
            className={cn("relative size-11 overflow-hidden rounded-md bg-black/60", t.courant && "pouls ring-2 ring-white")}
          >
            {t.championId && (
              <>
                <img src={parId.get(t.championId)?.imageUrl} alt={`${nom(t.championId)} banni`} className="tampon size-full grayscale" />
                <span className="absolute inset-0 m-auto h-0.5 w-[130%] -translate-x-[12%] -rotate-45 bg-rouge" />
              </>
            )}
          </li>
        ))}
      </ol>
      <ol aria-label="Picks" className="grid flex-1 grid-cols-5 gap-1.5 lg:grid-cols-1">
        {de("pick").map((t) => {
          const vu = t.championId ?? (t.courant ? choisi : null);
          return (
            <li
              key={t.numero}
              title={t.libelle}
              className={cn("relative min-h-24 overflow-hidden rounded-lg bg-white/7", t.courant && "ring-2 ring-white", droite && "lg:text-right")}
            >
              {vu && (
                <img
                  key={vu}
                  src={splashUrl(vu)}
                  alt=""
                  className={cn("croise absolute inset-0 size-full object-cover object-[50%_22%]", !t.championId && "opacity-50 grayscale")}
                />
              )}
              {t.championId && (
                <>
                  <span className="eclair" />
                  <span className={cn("absolute inset-y-0 w-1.5", droite ? "right-0 bg-rouge" : "left-0 bg-bleu")} />
                </>
              )}
              {vu && <span className="absolute inset-0 bg-linear-to-t from-black/80 to-transparent" />}
              <span className="titre absolute inset-x-2 bottom-2 truncate text-lg sm:text-2xl lg:inset-x-4 lg:text-4xl">{vu && nom(vu)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Sans rien à jouer ici : les vingt tours dans l'ordre et, en Fearless, les champions des games d'avant. */
function Suivi({ draft, tours, parId }: { draft: Draft; tours: TourDeLaDraft[]; parId: Map<string, Champion> }) {
  const nom = (id: string) => parId.get(id)?.name ?? id;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4">
      <ol aria-label="Ordre Tournament" className="flex max-w-xl flex-wrap justify-center gap-1.5">
        {tours.map((t) => (
          <li
            key={t.numero}
            aria-current={t.courant ? "step" : undefined}
            title={`${t.numero}. ${t.libelle}${t.championId ? ` : ${nom(t.championId)}` : ""}`}
            className={cn(
              "relative flex size-12 items-center justify-center overflow-hidden rounded-md border-b-3 bg-black/50",
              t.side === "blue" ? "border-bleu" : "border-rouge",
              t.courant && "pouls ring-2 ring-white",
            )}
          >
            {t.championId ? (
              <img src={parId.get(t.championId)?.imageUrl} alt={nom(t.championId)} className={cn("size-full object-cover", t.action === "ban" && "opacity-60 grayscale")} />
            ) : (
              <span className="text-xs text-zinc-300">{t.action === "ban" ? "Ban" : "Pick"}</span>
            )}
          </li>
        ))}
      </ol>
      {draft.championsDejaJoues && draft.championsDejaJoues.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <h2 className="text-sm text-zinc-300">Déjà joués dans la série (Fearless)</h2>
          <ul aria-label="Champions déjà joués (Fearless)" className="flex flex-wrap justify-center gap-1.5">
            {draft.championsDejaJoues.map((id) => (
              <li key={id} className="flex items-center gap-1.5 rounded-md bg-black/50 py-1 pr-2 pl-1 text-sm">
                {parId.has(id) && <img src={parId.get(id)!.imageUrl} alt="" className="size-6 rounded opacity-70 grayscale" />}
                <span>{nom(id)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const roleDeLaVoie: Record<Voie, Role> = { top: "Top", jungle: "Jungle", mid: "Mid", adc: "Adc", support: "Support" };

/** Le champion du tour courant, choisi parmi ceux encore disponibles. */
function ChoixChampion({
  draft,
  champions,
  jeu,
  choisi,
  onChoisir,
}: {
  draft: Draft;
  champions: Champion[];
  jeu: JeuDuTour | null;
  choisi: string | null;
  onChoisir: (id: string) => void;
}) {
  const tour = draft.tourCourant!;
  const [recherche, setRecherche] = useState("");
  const [voie, setVoie] = useState<Voie | null>(null);
  const pris = championsPris(draft.actions);
  const dejaJoues = new Set(draft.championsDejaJoues ?? []);
  const verbe = tour.action === "ban" ? "Bannir" : "Choisir";
  const nomChoisi = champions.find((c) => c.id === choisi)?.name;
  const jouable = jeu !== null && choisi !== null && !pris.has(choisi) && !jeu.pending;
  const valider = () => jouable && jeu.onJouer(tour.numero, choisi);

  return (
    <>
      <div className="flex flex-wrap justify-center gap-2">
        <Input
          type="search"
          aria-label="Rechercher un champion"
          placeholder="Rechercher un champion"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="min-w-44 flex-1"
        />
        <div role="group" aria-label="Filtrer par voie" className="flex gap-1">
          {[{ id: null, libelle: "Tous" }, ...VOIES].map((v) => (
            <button
              key={v.libelle}
              type="button"
              aria-pressed={voie === v.id}
              title={v.libelle}
              onClick={() => setVoie(v.id)}
              className={cn("flex size-11 items-center justify-center rounded-lg", voie === v.id ? "bg-white/25 ring-2 ring-white" : "bg-black/50 hover:bg-white/15")}
            >
              {v.id && (
                <span aria-hidden>
                  <IconeRole role={roleDeLaVoie[v.id]} className="size-5" />
                </span>
              )}
              <span className={v.id ? "sr-only" : "text-sm"}>{v.libelle}</span>
            </button>
          ))}
        </div>
      </div>
      {jeu?.error != null && <ErrorAlert error={jeu.error} />}
      <ul className="grid max-h-[45vh] auto-rows-max grid-cols-[repeat(auto-fill,minmax(58px,1fr))] content-start gap-1.5 overflow-y-auto p-1 lg:h-0 lg:max-h-none lg:min-h-72 lg:grow">
        {filtrerChampions(champions, recherche, voie).map((c) => {
          const indisponible = pris.has(c.id);
          const dejaJoue = dejaJoues.has(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                title={c.name}
                disabled={indisponible || !jeu}
                aria-pressed={choisi === c.id}
                onClick={() => onChoisir(c.id)}
                onDoubleClick={valider}
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-md transition duration-150",
                  choisi === c.id ? "z-10 scale-110 ring-3 ring-white" : !indisponible && "enabled:hover:z-10 enabled:hover:scale-110",
                )}
              >
                <img src={c.imageUrl} alt="" loading="lazy" className={cn("size-full scale-110", indisponible && "opacity-25 grayscale", dejaJoue && "opacity-50 grayscale")} />
                <span className="sr-only">{c.name}</span>
                {dejaJoue && (
                  <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-black/80 text-[11px] text-white">
                    <HistoryIcon aria-hidden className="size-3" />
                    <span>Joué</span>
                  </span>
                )}
                {dejaJoue && <span className="sr-only">(déjà joué dans la Série)</span>}
                {indisponible && <span className="sr-only">(indisponible)</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {jeu && (
        <Button size="lg" variant={tour.action === "ban" ? "destructive" : "default"} disabled={!jouable} onClick={valider}>
          {nomChoisi ? `${verbe} ${nomChoisi}` : verbe}
        </Button>
      )}
    </>
  );
}

import { useQueryClient } from "@tanstack/react-query";
import { BanIcon, CrownIcon, HistoryIcon, LockIcon, PauseIcon, PlayIcon, RotateCcwIcon, SwordsIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Marque } from "@/components/app-shell";
import { Fond, Particules, Phase, Revelation } from "@/components/draft-champions-effets";
import { BoutonDuChat, ChatDeLaDraft, useChatDeLaDraft } from "@/components/draft-champions-chat";
import { VotesDeLaDraft, voteEnCours } from "@/components/draft-champions-votes";
import { IconeRole, type Role } from "@/components/icones-de-jeu/icone-role";
import { RolesEtSideDuLien } from "@/components/roles-et-side";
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
import { bruit, preparerChampion, sonDuChampion, useSonsDeLaDraft, useVolume } from "@/lib/draft-sons";
import { portraitUrl, splashUrl } from "@/lib/images-de-champion";
import { parRole } from "@/lib/picker";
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
  // Seulement au premier chargement : sans draft ouverte (404), chaque nouvelle lecture repasse en « pending ».
  const pasEncoreLue = draft.isPending && !draft.isFetchedAfterMount;
  if (acces.isPending || pasEncoreLue) return <Attente titre="Draft"><LoadingRows /></Attente>;

  // Un Lien spectateur sur la page capitaine ne donne aucune action.
  const equipe = equipeDuLien;
  const badge = equipe ? `Tu es le capitaine de l'Équipe ${equipe}` : "En direct · lecture seule";

  // « Prêt » vaut pour chaque game de la Série : tant qu'elle est en cours et qu'aucune draft n'est ouverte
  // (la première, après un Reset, ou la suivante une fois la game terminée), le Capitaine peut se déclarer prêt.
  const pretCapitaine = equipe && acces.data.pretPossible && (
    <PretDuCapitaine
      pret={acces.data.pret}
      refus={acces.data.pretRefuse ?? null}
      adversairePret={acces.data.adversairePret}
      enCours={pret.isPending}
      erreur={pret.isError ? pret.error : null}
      onChange={(valeur) => pret.mutate({ ...path, body: { pret: valeur } })}
    />
  );
  const son = <BoutonSon coupe={sons.coupe} basculer={sons.basculer} />;

  if (!draftOuverte && acces.data.preparation?.serieEnCours === false) {
    return (
      <Attente titre="Série terminée" badge={badge}>
        <p>Plus de game à préparer sur ce lien : la Série est finie.</p>
      </Attente>
    );
  }

  if (!draftOuverte && acces.data.preparation?.modeDeDraft === "BlindPick") {
    // Blind pick (ADR 0032) : jamais de draft sur le site, la game démarre aux deux « prêts ».
    const lancee = !acces.data.pretPossible && !acces.data.preparation.sideModifiable;
    return (
      <Attente titre={lancee ? "Game lancée" : equipe ? "Prêt pour la game ?" : "Ça va commencer"} badge={badge} game={acces.data.preparation?.numeroDeGame}>
        {lancee ? (
          <p>La game est lancée : choisis ton champion dans le client LoL. Garde ton lien, c'est le même pour la game suivante.</p>
        ) : (
          <>
            <p>Blind pick : pas de draft sur le site. La game démarre quand les deux Capitaines sont prêts ; chacun choisit son champion dans le client LoL.</p>
            <RolesEtSideDuLien lien={lien} acces={acces.data} />
            {pretCapitaine}
          </>
        )}
      </Attente>
    );
  }

  if (!draftOuverte) {
    return problemStatus(draft.error) === 404 || draft.isPending ? (
      <Attente titre={equipe ? "Prêt pour la draft ?" : "Ça va commencer"} badge={badge} game={acces.data.preparation?.numeroDeGame} actions={son}>
        {draft.data && (
          <p role="status" className="surgit">
            <strong className="block">Draft remise à zéro</strong>
            Les bans, les picks et le chrono sont effacés.
          </p>
        )}
        <p>La Draft de champions n'est pas encore ouverte : elle démarre toute seule quand les deux Capitaines sont prêts.</p>
        <RolesEtSideDuLien lien={lien} acces={acces.data} />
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
      key={draftOuverte.gameId}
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
      fin={
        // Entre deux games, la draft précédente reste affichée : la préparation de la suivante se fait dessous.
        draftOuverte.terminee && acces.data.preparation?.sideModifiable ? (
          <>
            <RolesEtSideDuLien lien={lien} acces={acces.data} />
            {pretCapitaine}
          </>
        ) : (
          pretCapitaine
        )
      }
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
function Attente({ titre, badge, game, actions, children }: { titre: string; badge?: string; game?: number; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="scene relative flex min-h-screen flex-col overflow-hidden">
      <img src={splashUrl("Azir", 14)} alt="" className="zoom-lent absolute inset-0 size-full object-cover object-[50%_20%] opacity-45" />
      <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/70 to-fond/40" />
      <header className="relative flex items-center justify-between px-4 py-2">
        <Marque />
        {actions}
      </header>
      <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-5 px-4 pb-24 text-center text-lg">
        {game && <p className="titre rounded-full bg-white px-5 py-1 text-3xl text-black">Game {game}</p>}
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
  refus,
  adversairePret,
  enCours,
  erreur,
  onChange,
}: {
  pret: boolean;
  /** Pourquoi il ne peut pas encore être prêt (side, rôles), null s'il le peut. */
  refus: string | null;
  adversairePret: boolean;
  enCours: boolean;
  erreur: unknown;
  onChange: (pret: boolean) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <Button size="lg" variant={pret ? "outline" : "default"} disabled={enCours || (!pret && refus != null)} onClick={() => { bruit("verrou"); onChange(!pret); }}>
        {pret ? "Je ne suis plus prêt" : "Je suis prêt"}
      </Button>
      {refus && !pret && <p className="text-or">{refus}</p>}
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

/** Couper le son, et son volume : un curseur de 0 à 100 %, retenu sur l'appareil. */
function BoutonSon({ coupe, basculer }: { coupe: boolean; basculer: () => void }) {
  const { volume, regler } = useVolume();
  const Icone = coupe ? VolumeXIcon : Volume2Icon;
  const nom = coupe ? "Remettre le son" : "Couper le son";
  return (
    <span className="flex items-center gap-1">
      <Button variant="ghost" size="icon" aria-label={nom} title={nom} onClick={basculer}>
        <Icone className="size-5" />
      </Button>
      <input
        type="range"
        aria-label="Volume"
        title={`Volume ${Math.round(volume * 100)} %`}
        min={0}
        max={100}
        step={5}
        value={Math.round(volume * 100)}
        disabled={coupe}
        onChange={(e) => regler(Number(e.target.value) / 100)}
        className="w-20 accent-white disabled:opacity-40"
      />
    </span>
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
  /** Vue en lecture seule du lien public : le tour annoncé en grand, la grille pour regarder sans choisir. */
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
  // Le spectateur a la grille aussi, pour regarder les champions : désactivée, comme un capitaine qui attend.
  const grille = tour !== null && (jeu !== null || equipe !== null || spectateur);
  // Seuls les champions verrouillés sous nos yeux ont leur effet ; un Reset repart de zéro.
  const joues = draft.actions.length;
  const [depart, setDepart] = useState(joues);
  if (joues < depart) setDepart(joues);
  const neuf = plein && joues > depart ? tours[joues - 1]! : null;
  const cleChoisie = choisi && parId.get(choisi)?.key;
  useEffect(() => { if (plein && cleChoisie) preparerChampion(cleChoisie); }, [plein, cleChoisie]);
  const cleNeuve = neuf?.action === "pick" ? parId.get(neuf.championId!)?.key : undefined;
  useEffect(() => { if (cleNeuve) sonDuChampion(cleNeuve); }, [cleNeuve]);

  return (
    <div
      className={cn(
        "draft relative flex flex-col overflow-hidden bg-fond text-white",
        plein ? "min-h-screen" : "rounded-xl",
        avecChat && "xl:pr-72",
        draft.pause && "fige",
        jeu && "a-moi",
        tour?.action === "ban" ? "au-ban" : "au-pick",
        tour?.side,
      )}
    >
      <Fond champion={fond ?? null} side={tour?.side ?? "blue"} />
      <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/70 to-fond/50" />
      {tour && <div key={tour.side} aria-hidden className="draft-lueur" />}
      {plein && <Particules tour={neuf} />}
      {neuf && <Revelation key={neuf.numero} tour={neuf} nom={parId.get(neuf.championId!)?.name ?? ""} par={`l'Équipe ${neuf.equipe}`} />}
      {plein && tour && <Phase action={tour.action} />}
      {entete}
      {plein && draft.terminee ? (
        <FinDeDraft draft={draft} tours={tours} parId={parId} suite={fin} />
      ) : (
        <EtatDuTour draft={draft} equipe={equipe} consigne={consigne} spectateur={spectateur} plein={plein} />
      )}
      {children && <div className="relative z-10 flex flex-col gap-2 px-4">{children}</div>}
      {!(plein && draft.terminee) && (
        <div
          className={cn(
            "relative z-10 grid flex-1 gap-4 px-4 py-4 lg:grid-cols-[minmax(180px,1fr)_minmax(0,2.1fr)_minmax(180px,1fr)]",
            !plein && "lg:min-h-[560px]",
            neuf?.action === "ban" && (neuf.numero % 2 ? "secousse" : "secousse-bis"),
          )}
        >
          {(["blue", "red"] as const).map((side) => (
            <CoteDraft key={side} side={side} draft={draft} tours={tours} parId={parId} choisi={choisi} neuf={neuf?.numero} />
          ))}
          <section aria-label="Champions" className="flex min-w-0 flex-col gap-3 lg:order-2">
            {grille ? (
              <ChoixChampion
                draft={draft}
                champions={champions}
                jeu={jeu}
                choisi={choisi}
                onChoisir={(id) => setSelection({ tour: tour.numero, id })}
              />
            ) : (
              <Suivi draft={draft} tours={tours} parId={parId} />
            )}
          </section>
        </div>
      )}
      {avecEquipes && draft.terminee && (draft.teamA.length > 0 || draft.teamB.length > 0) && (
        <div className="relative z-10 mx-auto grid w-full max-w-7xl gap-x-10 gap-y-4 px-4 pb-20 md:grid-cols-2">
          <TeamCard equipe="A" players={draft.teamA} capitaine={draft.capitaineA} />
          <TeamCard equipe="B" players={draft.teamB} capitaine={draft.capitaineB} />
        </div>
      )}
      {arret && <div className="arret contents">{arret}</div>}
    </div>
  );
}

/** Le tour en grand et son chrono, dont les deux barres se vident vers le centre. */
function EtatDuTour({ draft, equipe, consigne, spectateur, plein }: { draft: Draft; equipe: string | null; consigne?: string; spectateur: boolean; plein: boolean }) {
  const maintenant = useMaintenant();
  const tour = draft.tourCourant;
  if (draft.terminee || !tour) {
    return (
      <div role="status" className="relative z-10 px-4 pt-4 text-center">
        <p className="titre draft-annonce text-[clamp(38px,5vw,68px)]">Draft terminée</p>
      </div>
    );
  }

  const aToi = equipe !== null && tour.equipe === equipe;
  const ban = tour.action === "ban";
  // En pause, l'échéance n'avance plus : le temps gelé est dans la fenêtre de pause.
  const secondes = draft.pause ? Math.ceil(draft.pause.tempsRestantTourMs / 1000) : secondesRestantes(tour, maintenant);
  const presse = secondes <= 10;
  const Icone = ban ? BanIcon : SwordsIcon;
  const barre = (versLeCentre: boolean) => (
    <svg aria-hidden viewBox={`0 0 ${DUREE_TOUR_S} 1`} preserveAspectRatio="none" className={cn("h-1.5 flex-1 rounded-full bg-white/15", versLeCentre && "-scale-x-100")}>
      <rect
        width={Math.min(DUREE_TOUR_S, secondes)}
        height="1"
        className={cn("transition-[width] duration-1000 ease-linear", secondes <= 5 ? "fill-rouge" : presse ? "fill-or" : tour.side === "blue" ? "fill-bleu" : "fill-rouge")}
      />
    </svg>
  );

  return (
    <div className="relative z-10 flex flex-col items-center px-4 pt-2 text-center">
      <h1 key={tour.numero} className={cn("titre draft-annonce flex items-center gap-4 text-[clamp(38px,5vw,68px)]")}>
        <Icone aria-hidden strokeWidth={2.6} className={cn("size-[0.72em]", !ban && tour.side === "blue" ? "text-bleu" : "text-rouge")} />
        {aToi ? `À toi de ${ban ? "bannir" : "choisir"}` : `L'Équipe ${tour.equipe} ${ban ? "bannit" : "choisit"}`}
      </h1>
      <p aria-label="Tour courant" className="text-sm text-zinc-300">
        Tour {tour.numero}/{draft.tours.length} · {libelleTour(draft.tours, tour.numero)}
      </p>
      <div className="mt-2 flex w-full max-w-xl items-center gap-3">
        {barre(true)}
        <span aria-label="Temps restant" key={presse ? secondes : "calme"} className={cn("titre min-w-14 text-5xl", presse && "draft-bat", presse && (secondes <= 5 ? "text-rouge" : "text-or"))}>
          {secondes} s
        </span>
        {barre(false)}
      </div>
      {plein && presse && secondes > 0 && !draft.pause && <><Tic secondes={secondes} /><div aria-hidden key={secondes} className={cn("draft-urgence", secondes <= 5 && "vif")} /></>}
      {!draft.pause && !spectateur && (
        <p className="mt-1 text-sm text-zinc-300">{consigne ?? (aToi ? `Équipe ${tour.equipe}, c'est ton tour` : `Au tour de l'Équipe ${tour.equipe}`)}</p>
      )}
    </div>
  );
}

/** Les dix dernières secondes s'entendent, une par une. */
function Tic({ secondes }: { secondes: number }) {
  useEffect(() => bruit(secondes <= 5 ? "chrono-5" : "chrono-10"), [secondes]);
  return null;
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
  neuf,
}: {
  side: "blue" | "red";
  /** Le tour révélé en ce moment : sa case se remplit quand la révélation se referme. */
  neuf?: number;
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
        <CrownIcon aria-hidden className="size-5 self-center fill-or text-or" />
        {capitaine ?? `Équipe ${equipe}`}
        {capitaine && <span className="font-sans text-sm font-normal tracking-normal text-zinc-300 normal-case">équipe {equipe}</span>}
      </h2>
      {joueurs.length > 0 && (
        <ul aria-label={`Joueurs de l'Équipe ${equipe}`} className={cn("flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-zinc-300", droite && "lg:justify-end")}>
          {parRole(joueurs).map((p) => (
            <li key={p.playerId} className="flex items-center gap-1">
              {p.role && <IconeRole role={p.role} className="size-4" />}
              {p.prenom}
            </li>
          ))}
        </ul>
      )}
      <ol aria-label="Bans" className={cn("flex gap-1.5", droite && "lg:justify-end")}>
        {de("ban").map((t) => (
          <li
            key={t.numero}
            title={t.championId ? `${t.libelle} : ${nom(t.championId)}` : t.libelle}
            className={cn("draft-ban relative grid size-12 place-items-center overflow-hidden bg-black/60", t.courant && "courant", side)}
            data-tour={t.numero}
          >
            {!t.championId && <BanIcon aria-hidden className={cn("size-5", t.courant ? "text-white" : "text-white/20")} />}
            {t.championId && (
              <>
                <img src={parId.get(t.championId)?.imageUrl} alt={`${nom(t.championId)} banni`} className="tampon size-full scale-110 grayscale brightness-75" />
                <span className="draft-raie" />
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
              data-tour={t.numero}
              className={cn("draft-pick relative min-h-24 bg-white/7", side, t.courant && "courant", t.championId && "plein", t.numero === neuf && "neuf", droite && "lg:text-right")}
            >
              {!vu && <SwordsIcon aria-hidden className={cn("absolute top-1/2 size-9 -translate-y-1/2", droite ? "left-1/2 lg:left-6" : "right-1/2 lg:right-6", t.courant ? "pouls text-white" : "text-white/10")} />}
              {vu && (
                <img
                  key={`${vu}${!!t.championId}`}
                  src={splashUrl(vu)}
                  alt=""
                  className={cn("absolute inset-y-0 -inset-x-6 h-full w-[calc(100%+48px)] max-w-none object-cover object-[50%_22%]", t.championId ? "draft-entre" : "croise opacity-55 grayscale")}
                />
              )}
              {t.championId && (
                <>
                  <span className="eclair" />
                  <span className="draft-reflet" />
                  <span className={cn("absolute inset-y-0 w-1.5", droite ? "right-0 bg-rouge" : "left-0 bg-bleu")} />
                </>
              )}
              {vu && <span className="absolute inset-0 bg-linear-to-t from-black/80 to-transparent" />}
              <span className="titre absolute inset-x-2 bottom-2 truncate text-lg sm:text-2xl lg:inset-x-4 lg:text-4xl">{vu && <span key={`${vu}${!!t.championId}`} className="draft-nom">{nom(vu)}</span>}</span>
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
              <img src={parId.get(t.championId)?.imageUrl} alt={nom(t.championId)} className={cn("tampon size-full object-cover", t.action === "ban" && "opacity-60 grayscale")} />
            ) : (
              <>
                {t.action === "ban" ? <BanIcon aria-hidden className="size-5 text-zinc-300" /> : <SwordsIcon aria-hidden className="size-5 text-zinc-300" />}
                <span className="sr-only">{t.action === "ban" ? "Ban" : "Pick"}</span>
              </>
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
  // Seuil anti-OTP (ADR 0033) : au tour de ban, ceux que l'Équipe du tour ne peut plus bannir.
  const plusBannissables = new Set(
    tour.action === "ban" ? (tour.equipe === "A" ? draft.championsPlusBannissablesA : draft.championsPlusBannissablesB) : [],
  );
  const verbe = tour.action === "ban" ? "Bannir" : "Choisir";
  const nomChoisi = champions.find((c) => c.id === choisi)?.name;
  // Fearless : bannir un champion déjà joué serait un ban perdu.
  const banPerdu = (id: string) => tour.action === "ban" && dejaJoues.has(id);
  const jouable = jeu !== null && choisi !== null && !pris.has(choisi) && !plusBannissables.has(choisi) && !banPerdu(choisi) && !jeu.pending;
  const valider = () => {
    if (!jouable) return;
    bruit("verrou");
    jeu.onJouer(tour.numero, choisi);
    setRecherche("");
  };
  const IconeAction = tour.action === "ban" ? BanIcon : LockIcon;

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
              onClick={() => { bruit("filtre"); setVoie(v.id); }}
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
      <ul className="draft-grille grid max-h-[45vh] auto-rows-max grid-cols-[repeat(auto-fill,minmax(58px,1fr))] content-start gap-1.5 overflow-y-auto p-1 lg:h-0 lg:max-h-none lg:min-h-72 lg:grow">
        {filtrerChampions(champions, recherche, voie).map((c) => {
          const indisponible = pris.has(c.id);
          const dejaJoue = dejaJoues.has(c.id);
          const plusBannissable = plusBannissables.has(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                title={c.name}
                disabled={indisponible || plusBannissable || banPerdu(c.id) || !jeu}
                aria-pressed={choisi === c.id}
                onPointerEnter={() => jeu && !indisponible && !plusBannissable && !banPerdu(c.id) && bruit("survol")}
                onClick={() => { bruit("clic"); onChoisir(c.id); }}
                onDoubleClick={valider}
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-md transition duration-150",
                  !indisponible && choisi !== c.id && "enabled:hover:z-10 enabled:hover:scale-115 enabled:hover:ring-2 enabled:hover:ring-white/70",
                  choisi === c.id && "draft-vise z-10 scale-115",
                )}
              >
                <img src={c.imageUrl} alt="" loading="lazy" className={cn("size-full scale-110", indisponible && "opacity-25 grayscale", (dejaJoue || plusBannissable) && "opacity-50 grayscale")} />
                <span className="sr-only">{c.name}</span>
                {choisi === c.id && <span aria-hidden className="absolute inset-0 grid place-items-center bg-black/35"><IconeAction strokeWidth={2.6} className="tampon size-7 text-white" /></span>}
                {indisponible && <BanIcon aria-hidden className="absolute inset-0 m-auto size-6 text-white/45" />}
                {plusBannissable ? (
                  <span className="absolute inset-x-0 bottom-0 bg-black/80 text-center text-[10px] leading-tight text-white">Plus bannissable</span>
                ) : dejaJoue && (
                  <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-black/80 text-[11px] text-white">
                    <HistoryIcon aria-hidden className="size-3" />
                    <span>Joué</span>
                  </span>
                )}
                {dejaJoue && <span className="sr-only">(déjà joué dans la Série)</span>}
                {plusBannissable && <span className="sr-only">(plus bannissable par cette Équipe)</span>}
                {indisponible && <span className="sr-only">(indisponible)</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {jeu && (
        <Button size="lg" variant={tour.action === "ban" ? "destructive" : "default"} disabled={!jouable} onPointerEnter={() => jouable && bruit("survol-verrou")} onClick={valider} className={cn("draft-verrou titre h-14 text-3xl", jouable && "pret")}>
          <IconeAction aria-hidden strokeWidth={2.6} className="size-6" />
          {nomChoisi ? `${verbe} ${nomChoisi}` : verbe}
        </Button>
      )}
    </>
  );
}

/** La fin : les dix champions tombent en lames, comme l'affiche d'une game ; dessous, les bans et ce qu'il reste à faire. */
function FinDeDraft({ draft, tours, parId, suite }: { draft: Draft; tours: TourDeLaDraft[]; parId: Map<string, Champion>; suite: ReactNode }) {
  const nom = (id: string) => parId.get(id)?.name ?? id;
  const de = (side: string, action: string) => tours.filter((t) => t.side === side && t.action === action && t.championId);
  const capitaine = (side: "blue" | "red") => {
    const equipe = side === "blue" ? draft.equipeBlue : draft.equipeRed;
    const [joueurs, id] = equipe === "A" ? [draft.teamA, draft.capitaineA] : [draft.teamB, draft.capitaineB];
    return joueurs.find((p) => p.playerId === id)?.prenom ?? `Équipe ${equipe}`;
  };
  return (
    <div className="relative z-10 mb-6">
      <div className="px-4 pt-2 pb-4 text-center">
        <p role="status" className="text-zinc-300">Draft terminée</p>
        <h1 className="titre draft-annonce text-[clamp(44px,6vw,84px)]">À vous de jouer</h1>
      </div>
      <div className="affiche entree draft-affiche">
        {(["blue", "red"] as const).map((side, i) => (
          <ol key={side} aria-label={`Picks de ${capitaine(side)}`} className={cn("camp", i ? "b cote-rouge order-3" : "a")}>
            {de(side, "pick").map((t) => (
              <li key={t.numero} className="lame">
                <img src={portraitUrl(t.championId!)} alt="" className="image" />
                <span className="bas titre nom text-[clamp(20px,2.3vw,40px)]">{nom(t.championId!)}</span>
              </li>
            ))}
          </ol>
        ))}
        <div className="lame-score order-2"><div className="contenu !justify-center"><span className="titre tampon text-7xl [animation-delay:1.1s]">VS</span></div></div>
      </div>
      <div className="mt-4 flex flex-wrap justify-between gap-4 px-6">
        {(["blue", "red"] as const).map((side) => (
          <div key={side} className={cn("surgit flex items-center gap-3 [animation-delay:0.9s]", side === "red" && "flex-row-reverse")}>
            <h2 className={cn("titre text-4xl", side === "blue" ? "text-bleu" : "text-rouge")}>{capitaine(side)}</h2>
            <ol aria-label="Bans" className="flex gap-1.5">
              {de(side, "ban").map((t) => (
                <li key={t.numero} title={nom(t.championId!)} className={cn("draft-ban relative size-12 overflow-hidden", side)}>
                  <img src={parId.get(t.championId!)?.imageUrl} alt={`${nom(t.championId!)} banni`} className="size-full scale-110 grayscale brightness-75" />
                  <span className="draft-raie" />
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div className="surgit mx-auto mt-8 grid max-w-5xl gap-4 px-4 [animation-delay:0.6s] md:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-xl bg-black/60 p-5">
          <h2 className="titre text-3xl">Lancez la game</h2>
          <p className="text-zinc-300">Créez la partie personnalisée dans LoL, avec le Companion ouvert sur au moins un PC. Le résultat arrivera tout seul sur le site.</p>
        </section>
        <section className="flex flex-col items-start gap-2 rounded-xl bg-black/60 p-5">
          <h2 className="titre text-3xl">Cette page peut être fermée</h2>
          <p className="text-zinc-300">Garde juste ton lien : c'est le même pour la game suivante de la série.</p>
          <Button asChild className="mt-2"><a href="/">Retour sur Shameless</a></Button>
        </section>
      </div>
      {suite && <div className="mt-6">{suite}</div>}
    </div>
  );
}

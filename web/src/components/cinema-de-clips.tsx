import { Link } from "@tanstack/react-router";
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  Settings2Icon,
  Volume1Icon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { type MouseEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ClipMiniature, clipVideoUrl } from "@/components/clip-video";
import { FenetreDeRattachement } from "@/components/fil-de-clips";
import { Page } from "@/components/page";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { grouperParJour, libelleDeGame } from "@/lib/clips";
import { calendarCells, type Month, monthLabel } from "@/lib/history";
import { useConnecte } from "@/lib/session";
import { cn } from "@/lib/utils";

type Clip = Schemas["ClipDeLaListe"];

const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
/** Sans geste pendant ce temps, l'habillage s'efface pour laisser voir le clip. */
const REPOS_MS = 2500;

const CLE_VOLUME = "volume-des-clips";
/** Le volume choisi la dernière fois, plein sinon. */
const volumeRetenu = () => {
  try {
    const n = Number(localStorage.getItem(CLE_VOLUME));
    return n > 0 && n <= 1 ? n : 1;
  } catch {
    return 1;
  }
};
/** Faux sur iPhone et iPad : Safari y ignore le volume demandé par la page. */
const volumeReglable = (v: HTMLVideoElement) => {
  const avant = v.volume;
  v.volume = 0.5;
  const reglable = v.volume === 0.5;
  v.volume = avant;
  return reglable;
};

const moisDe = (jour: string) => jour.slice(0, 7);
const enMois = (mois: string): Month => ({ year: Number(mois.slice(0, 4)), month: Number(mois.slice(5)) });
const dateDe = (jour: string) =>
  new Date(`${jour}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const pluriel = (n: number) => `${n} clip${n > 1 ? "s" : ""}`;

/** Les clips plein écran, soirée par soirée : ils s'enchaînent, et le calendrier mène à une date. `clip` : celui à montrer d'abord. */
export function CinemaDeClips({ jour: jourVoulu, clip: clipVoulu, onJour }: { jour?: string; clip?: number; onJour: (jour: string) => void }) {
  // shortcut: tous les clips sont lus, 200 à la fois, pour savoir quels jours en ont ; à remplacer par un résumé par mois côté API au-delà de quelques milliers.
  const { data, error, isPending, isError, hasNextPage, isFetching, fetchNextPage } = $api.useInfiniteQuery(
    "get",
    "/clips",
    { params: { query: { taille: 200 } } },
    {
      initialPageParam: 1,
      pageParamName: "page",
      getNextPageParam: (page) => (page.page * page.taille < page.total ? page.page + 1 : undefined),
    },
  );
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);

  if (isPending) return <Page><LoadingRows /></Page>;
  if (!data) return <Page><ErrorAlert error={error} /></Page>;

  const parJour = grouperParJour(data.pages.flatMap((p) => p.items));
  const jourDuClip = [...parJour].find(([, clips]) => clips.some((c) => c.id === clipVoulu))?.[0];
  // Un vieux clip peut être dans une page pas encore lue.
  if (clipVoulu !== undefined && !jourDuClip && hasNextPage && !isError) return <Page><LoadingRows /></Page>;
  if (parJour.size === 0) {
    return (
      <Page className="text-center">
        <h2 className="titre pt-16 text-5xl">Aucun clip pour l'instant</h2>
        <p className="mt-3 text-doux">Poste une vidéo dans le salon #clips de Discord. Elle apparaîtra ici, à sa date.</p>
      </Page>
    );
  }
  const jours = [...parJour.keys()].sort();
  const jour = jourDuClip ?? (jourVoulu && parJour.has(jourVoulu) ? jourVoulu : jours.at(-1)!);
  return <Salle parJour={parJour} jours={jours} jour={jour} premier={clipVoulu} onJour={onJour} />;
}

/** iPhone : seul le lecteur de l'appareil passe en plein écran, par cette fonction de Safari. */
type VideoSafari = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

function Salle({
  parJour,
  jours,
  jour,
  premier,
  onJour,
}: {
  parJour: ReadonlyMap<string, Clip[]>;
  jours: string[];
  jour: string;
  premier?: number;
  onJour: (jour: string) => void;
}) {
  const [clipId, setClipId] = useState<number | null>(premier ?? null);
  const [muet, setMuet] = useState(true);
  const [volume, setVolume] = useState(volumeRetenu);
  const [reglage, setReglage] = useState(false);
  const [enPause, setEnPause] = useState(false);
  const [avance, setAvance] = useState(0);
  const [calendrier, setCalendrier] = useState(false);
  const [rattacher, setRattacher] = useState(false);
  const [enEchec, setEnEchec] = useState<number | null>(null);
  const [actif, bouger] = useActivite();
  const video = useRef<HTMLVideoElement>(null);
  const salle = useRef<HTMLDivElement>(null);
  const [pleinEcran, basculerPleinEcran] = usePleinEcran(salle, video);
  const reveil = useRef(false);
  const connecte = useConnecte();

  const clips = parJour.get(jour)!;
  const rang = Math.max(0, clips.findIndex((c) => c.id === clipId));
  const clip = clips[rang]!;
  const ordre = jours.flatMap((j) => parJour.get(j)!.map((c) => ({ jour: j, id: c.id })));
  const ici = ordre.findIndex((c) => c.id === clip.id);
  const mois = moisDe(jour);
  const montre = actif || enPause || calendrier || rattacher || enEchec === clip.id;

  const aller = (vers: { jour: string; id: number } | undefined) => {
    if (!vers) return;
    setClipId(vers.id);
    setAvance(0);
    setEnPause(false);
    if (vers.jour !== jour) onJour(vers.jour);
  };
  const ouvrirJour = (j: string) => {
    aller({ jour: j, id: parJour.get(j)![0]!.id });
    setCalendrier(false);
  };
  const lire = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };

  const son = () => {
    const v = video.current;
    // Sur iPhone, seuls les boutons du téléphone règlent le volume : l'icône y coupe et remet le son.
    if (v && !volumeReglable(v)) return setMuet(!muet);
    setMuet(false);
    setReglage(muet || !reglage);
  };
  const regler = (n: number) => {
    setMuet(n === 0);
    if (n === 0) return;
    setVolume(n);
    try {
      localStorage.setItem(CLE_VOLUME, String(n));
    } catch {
      // Stockage refusé : le volume vaut pour cette page.
    }
  };
  useEffect(() => {
    if (video.current) video.current.volume = volume;
  }, [volume]);

  // Au doigt, le premier appui ramène les commandes ; il ne doit pas en plus mettre en pause ou presser un bouton invisible.
  const appuyer = (e: PointerEvent) => {
    reveil.current = e.pointerType === "touch" && !montre;
    bouger();
  };
  const retenir = (e: MouseEvent) => {
    if (!reveil.current) return;
    reveil.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (rattacher || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") aller(ordre[ici + 1]);
      else if (e.key === "ArrowLeft") aller(ordre[ici - 1]);
      else if (e.key === "Escape") setCalendrier(false);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  return (
    <div
      ref={salle}
      onPointerMove={bouger}
      onPointerDownCapture={appuyer}
      onClickCapture={retenir}
      onKeyDown={bouger}
      onFocus={bouger}
      className={cn("scene relative h-[calc(100dvh-64px)] min-h-[260px] overflow-hidden bg-[#000]", !montre && "cursor-none")}
    >
      <video
        // Pas de `key` : garder le même élément garde le plein écran de l'iPhone d'un clip à l'autre.
        ref={video}
        src={clipVideoUrl(clip.id)}
        aria-label={`Clip de ${clip.auteurNom}`}
        autoPlay
        playsInline
        muted={muet}
        onClick={lire}
        onPlay={() => setEnPause(false)}
        onPause={() => setEnPause(true)}
        onEnded={() => aller(ordre[ici + 1])}
        onError={() => setEnEchec(clip.id)}
        onTimeUpdate={(e) => setAvance(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
        className="absolute inset-0 size-full object-contain"
      />
      {enEchec === clip.id && <p className="titre absolute inset-x-0 top-[38%] text-center text-4xl">Ce clip ne se lit pas</p>}

      <div className={cn("pointer-events-none absolute inset-0 transition-opacity duration-500 has-focus-visible:opacity-100", !montre && "opacity-0")}>
        <div className="absolute inset-0 bg-linear-to-t from-fond via-transparent via-45% to-transparent" />
        <div className="pointer-events-auto absolute inset-x-3 top-3 flex items-start justify-between gap-3 sm:inset-x-6">
          <h1 className="titre text-4xl text-shadow-lg">{monthLabel(enMois(mois))}</h1>
          <div className="relative flex gap-2">
            {connecte && (
              <Button asChild variant="outline" className={cn(pleinEcran && "hidden")}>
                <Link to="/clips" search={{ vue: "soiree" }}>
                  <Settings2Icon />
                  Gérer
                </Link>
              </Button>
            )}
            <Button variant="outline" aria-expanded={calendrier} onClick={() => setCalendrier(!calendrier)}>
              <CalendarDaysIcon />
              Calendrier
            </Button>
            {calendrier && <Calendrier key={mois} parJour={parJour} jours={jours} jour={jour} onChoisir={ouvrirJour} />}
          </div>
        </div>

        <Fleche cote="gauche" nom="Clip précédent" cible={ordre[ici - 1]} onAller={aller} />
        <Fleche cote="droite" nom="Clip suivant" cible={ordre[ici + 1]} onAller={aller} />

        <div className="absolute inset-x-3 bottom-4 flex flex-col gap-3 sm:inset-x-6">
          <section aria-label="Clip en cours" className="pointer-events-auto flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-lg first-letter:uppercase">{dateDe(jour)}</p>
              <h2 className="titre text-[clamp(48px,7vw,104px)]">{clip.auteurNom}</h2>
              <p className="text-zinc-300">
                {clip.game ? libelleDeGame(clip.game) : "Sans game"}
                {clips.length > 1 && `, clip ${rang + 1} sur ${clips.length}`}
              </p>
            </div>
            <div className={cn("flex flex-wrap gap-2", pleinEcran && "hidden")}>
              {clip.gameId != null && (
                <Button asChild variant="outline">
                  <Link to="/games/$gameId" params={{ gameId: String(clip.gameId) }}>
                    Ouvrir la game
                  </Link>
                </Button>
              )}
              {connecte && (
                <Button variant="ghost" onClick={() => setRattacher(true)}>
                  {clip.gameId == null ? "Rattacher à une game" : "Changer de game"}
                </Button>
              )}
            </div>
          </section>

          <div className="pointer-events-auto flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label={enPause ? "Lire" : "Pause"} onClick={lire}>
              {enPause ? <PlayIcon /> : <PauseIcon />}
            </Button>
            <input
              type="range"
              aria-label="Position dans le clip"
              min={0}
              max={1}
              step={0.001}
              value={avance}
              onChange={(e) => {
                const v = video.current;
                if (v?.duration) v.currentTime = Number(e.target.value) * v.duration;
                setAvance(Number(e.target.value));
              }}
              className="h-11 min-w-0 flex-1 accent-white"
            />
            <div className="relative">
              <Button size="icon" variant="ghost" aria-label={muet ? "Activer le son" : "Régler le volume"} aria-expanded={reglage} onClick={son}>
                {muet ? <VolumeXIcon /> : volume < 0.5 ? <Volume1Icon /> : <Volume2Icon />}
              </Button>
              {reglage && (
                <div className="surgit absolute bottom-full left-0 z-10 mb-1 flex w-11 justify-center rounded-lg bg-plan2 py-3 shadow-2xl">
                  <input
                    type="range"
                    aria-label="Volume"
                    aria-orientation="vertical"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muet ? 0 : volume}
                    onChange={(e) => regler(Number(e.target.value))}
                    className="h-28 w-full accent-white [direction:rtl] [writing-mode:vertical-lr]"
                  />
                </div>
              )}
            </div>
            <Button size="icon" variant="ghost" aria-label={pleinEcran ? "Quitter le plein écran" : "Plein écran"} onClick={basculerPleinEcran}>
              {pleinEcran ? <MinimizeIcon /> : <MaximizeIcon />}
            </Button>
          </div>

          {!pleinEcran && <Frise mois={mois} parJour={parJour} jour={jour} onChoisir={ouvrirJour} />}
        </div>
      </div>
      {rattacher && <FenetreDeRattachement clip={clip} onFermer={() => setRattacher(false)} />}
    </div>
  );
}

/**
 * Toute la salle passe en plein écran, pas la vidéo seule : les commandes restent, et les clips s'enchaînent sans en sortir.
 * Sur un téléphone, l'écran se met dans le sens de la vidéo.
 */
function usePleinEcran(salle: RefObject<HTMLDivElement | null>, video: RefObject<HTMLVideoElement | null>) {
  const [plein, setPlein] = useState(false);
  useEffect(() => {
    const change = () => setPlein(document.fullscreenElement != null);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  const basculer = async () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    const v = video.current as VideoSafari | null;
    if (!salle.current?.requestFullscreen) return v?.webkitEnterFullscreen?.();
    try {
      await salle.current.requestFullscreen();
      const sens = v && v.videoHeight > v.videoWidth ? "portrait" : "landscape";
      // `lock` n'est pas dans les types du DOM, et un ordinateur le refuse.
      await (screen.orientation as ScreenOrientation & { lock?: (sens: string) => Promise<void> }).lock?.(sens);
    } catch {
      // Refusé par le navigateur : le clip reste lisible comme il est.
    }
  };
  return [plein, () => void basculer()] as const;
}

/** Vrai juste après un geste, faux une fois la souris posée. */
function useActivite() {
  const [gestes, setGestes] = useState(0);
  const [actif, setActif] = useState(true);
  useEffect(() => {
    const minuteur = setTimeout(() => setActif(false), REPOS_MS);
    return () => clearTimeout(minuteur);
  }, [gestes]);
  const bouger = () => {
    setActif(true);
    setGestes((n) => n + 1);
  };
  return [actif, bouger] as const;
}

function Fleche({
  cote,
  nom,
  cible,
  onAller,
}: {
  cote: "gauche" | "droite";
  nom: string;
  cible: { jour: string; id: number } | undefined;
  onAller: (cible: { jour: string; id: number }) => void;
}) {
  if (!cible) return null;
  return (
    <Button
      size="icon"
      variant="outline"
      aria-label={nom}
      onClick={() => onAller(cible)}
      className={cn("pointer-events-auto absolute top-[42%] size-14 rounded-full [@media(max-height:500px)]:top-[26%]", cote === "gauche" ? "left-3 sm:left-6" : "right-3 sm:right-6")}
    >
      {cote === "gauche" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
    </Button>
  );
}

const cle = (mois: string, d: number) => `${mois}-${String(d).padStart(2, "0")}`;

/** Le mois en une ligne : un trait par jour, une image pour les jours qui ont des clips. Pas sur un téléphone couché : trop bas. */
function Frise({ mois, parJour, jour, onChoisir }: { mois: string; parJour: ReadonlyMap<string, Clip[]>; jour: string; onChoisir: (jour: string) => void }) {
  return (
    <div role="group" aria-label="Jours du mois" className="pointer-events-auto flex h-24 items-end gap-1 overflow-x-auto p-1 [@media(max-height:500px)]:hidden">
      {calendarCells(enMois(mois)).map((d) => {
        if (d === null) return null;
        const clips = parJour.get(cle(mois, d));
        if (!clips) return <span key={d} className="h-5 min-w-1 grow rounded-sm bg-white/15" />;
        const choisi = cle(mois, d) === jour;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={choisi}
            aria-label={`${dateDe(cle(mois, d))}, ${pluriel(clips.length)}`}
            onClick={() => onChoisir(cle(mois, d))}
            className={cn(
              "relative shrink-0 overflow-hidden rounded-md transition-[width,height,filter] duration-300",
              choisi ? "h-22 w-36 outline-3 outline-white" : "h-16 w-20 brightness-65 hover:brightness-110",
            )}
          >
            <ClipMiniature clipId={clips[0]!.id} className="absolute inset-0 h-full rounded-none" />
            <span className="titre absolute bottom-1 left-2 text-3xl text-shadow-lg">{d}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Le calendrier : on passe d'un mois qui a des clips au suivant, les mois vides sont sautés. */
function Calendrier({ parJour, jours, jour, onChoisir }: { parJour: ReadonlyMap<string, Clip[]>; jours: string[]; jour: string; onChoisir: (jour: string) => void }) {
  const [mois, setMois] = useState(moisDe(jour));
  const tous = [...new Set(jours.map(moisDe))];
  const rang = tous.indexOf(mois);
  return (
    <div role="dialog" aria-label="Choisir une date" className="surgit absolute top-13 right-0 z-10 w-[min(420px,calc(100vw-24px))] rounded-xl bg-plan p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <Button size="icon" variant="ghost" aria-label="Mois précédent" disabled={rang <= 0} onClick={() => setMois(tous[rang - 1]!)}>
          <ChevronLeftIcon />
        </Button>
        <p aria-live="polite" className="titre text-3xl">{monthLabel(enMois(mois))}</p>
        <Button size="icon" variant="ghost" aria-label="Mois suivant" disabled={rang >= tous.length - 1} onClick={() => setMois(tous[rang + 1]!)}>
          <ChevronRightIcon />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {JOURS.map((j) => (
          <span key={j} aria-hidden className="text-xs text-doux">{j}</span>
        ))}
        {calendarCells(enMois(mois)).map((d, i) => {
          const clips = d === null ? undefined : parJour.get(cle(mois, d));
          if (!clips) return <span key={`vide-${i}`} className="flex h-12 items-center justify-center text-sm text-zinc-600">{d}</span>;
          const choisi = cle(mois, d!) === jour;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={choisi}
              aria-label={`${dateDe(cle(mois, d!))}, ${pluriel(clips.length)}`}
              onClick={() => onChoisir(cle(mois, d!))}
              className={cn("flex h-12 flex-col items-center justify-center rounded-md", choisi ? "bg-white text-black" : "bg-plan2 hover:bg-gris")}
            >
              <span className="titre text-2xl">{d}</span>
              <span className="chiffre text-[11px] leading-none">{clips.length}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

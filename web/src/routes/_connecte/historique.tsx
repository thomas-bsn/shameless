import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsDownUpIcon, ClapperboardIcon, ClockIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ClipMiniature } from "@/components/clip-video";
import { FenetreDeRattachement, Lecteur } from "@/components/fil-de-clips";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { Page } from "@/components/page";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { anime } from "@/lib/anime";
import { useChampions } from "@/lib/draft-champions-queries";
import { dureeLabel, roleJoue, trierParRole } from "@/lib/game";
import { calendarCells, daysPlayed, gameWinner, jourDeSoiree, type Month, monthLabel, seriesScore, shiftMonth } from "@/lib/history";
import { splashUrl } from "@/lib/images-de-champion";
import { outcomeLabel } from "@/lib/series";
import { sessionQuery } from "@/lib/session";
import { cn } from "@/lib/utils";

type Serie = Schemas["SeriesHistoryResponse"];
type Game = Schemas["GameHistoryResponse"];
type Participant = Schemas["GameHistoryParticipantDto"];
type Clip = Schemas["ClipDeLaListe"];

const currentMonth = (): Month => {
  const now = jourDeSoiree(new Date());
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
};

const isMonth = (year: unknown, month: unknown) =>
  Number.isInteger(year) && Number.isInteger(month) && (month as number) >= 1 && (month as number) <= 12;

export const Route = createFileRoute("/_connecte/historique")({
  validateSearch: (search: Record<string, unknown>): { annee?: number; mois?: number } =>
    isMonth(search.annee, search.mois) ? { annee: search.annee as number, mois: search.mois as number } : {},
  component: Soirees,
});

const toSearch = ({ year, month }: Month) => ({ annee: year, mois: month });

function Soirees() {
  const search = Route.useSearch();
  const shown: Month = search.annee && search.mois ? { year: search.annee, month: search.mois } : currentMonth();
  const next = shiftMonth(shown, 1);
  const now = currentMonth();
  const hasNext = next.year * 12 + next.month <= now.year * 12 + now.month;
  const [grand, setGrand] = useState(false);

  const history = $api.useQuery("get", "/games/history/{year}/{month}", {
    params: { path: { year: shown.year, month: shown.month } },
  });
  const series = history.data?.games ?? [];

  return (
    <div className="pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-3 sm:px-6">
        <nav aria-label="Mois" className="flex items-center gap-2">
          <Button asChild variant="outline" size="icon">
            <Link to="." search={toSearch(shiftMonth(shown, -1))} aria-label="Mois précédent">
              <ChevronLeftIcon />
            </Link>
          </Button>
          <h1 className="titre min-w-56 text-center text-4xl">{monthLabel(shown)}</h1>
          {hasNext ? (
            <Button asChild variant="outline" size="icon">
              <Link to="." search={toSearch(next)} aria-label="Mois suivant">
                <ChevronRightIcon />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="icon" disabled aria-label="Mois suivant">
              <ChevronRightIcon />
            </Button>
          )}
        </nav>
        <div className="flex gap-2">
          <Button asChild variant="ghost">
            <Link to="/clips">
              <ClapperboardIcon />
              Tous les clips
            </Link>
          </Button>
          <Button variant="outline" aria-expanded={grand} onClick={() => anime(() => setGrand(!grand))}>
            {grand ? <ChevronsDownUpIcon /> : <CalendarDaysIcon />}
            {grand ? "Réduire" : "Calendrier"}
          </Button>
        </div>
      </div>
      {history.isPending ? (
        <Page><LoadingRows /></Page>
      ) : history.isError ? (
        <Page><ErrorAlert error={history.error} /></Page>
      ) : series.length === 0 ? (
        <Page className="text-center">
          <p className="titre pt-16 text-5xl">Aucune game ce mois-ci</p>
        </Page>
      ) : (
        <Mois key={`${shown.year}-${shown.month}`} month={shown} series={series} grand={grand} />
      )}
    </div>
  );
}

const WEEKDAYS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

const joueursDe = (g: Game) => [...g.teamA, ...g.teamB];
const mvpDe = (g: Game) => joueursDe(g).find((p) => p.badge === "MeilleurePerf");

/** Celui qui revient le plus dans une liste d'ids, et combien de fois ; undefined sur une liste vide. */
function lePlusVu(ids: number[]): { id: number; fois: number } | undefined {
  const compte = new Map<number, number>();
  for (const id of ids) compte.set(id, (compte.get(id) ?? 0) + 1);
  const [premier] = [...compte].sort((a, b) => b[1] - a[1]);
  return premier && { id: premier[0], fois: premier[1] };
}

function Mois({ month, series, grand }: { month: Month; series: Serie[]; grand: boolean }) {
  const days = daysPlayed(series);
  const joues = [...days.keys()].sort((a, b) => a - b);
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked !== null && days.has(picked) ? picked : joues.at(-1)!;
  const rang = joues.indexOf(selected);
  const choisir = (jour: number) => anime(() => setPicked(jour));

  const jour = (d: number) => {
    const played = days.get(d);
    if (!played) {
      return (
        <span key={d} title={`${d}, pas de soirée`} className={cn("rounded-sm bg-plan", grand ? "chiffre flex h-14 p-2 text-sm text-doux sm:h-28" : "jour min-w-1.5 grow")}>
          {grand && d}
        </span>
      );
    }
    const vedette = played.series.flatMap((s) => s.games).map(mvpDe).findLast((p) => p !== undefined);
    const choisi = d === selected;
    const date = new Date(month.year, month.month - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    return (
      <button
        key={d}
        type="button"
        aria-pressed={choisi}
        aria-label={`${date}, ${played.count} game${played.count > 1 ? "s" : ""}`}
        onClick={() => choisir(d)}
        className={cn(
          "scene relative overflow-hidden rounded-md bg-gris text-left",
          grand ? "h-14 sm:h-28" : cn("jour min-w-16", choisi ? "grow-[9]" : "grow-[4]"),
          choisi ? "outline-3 -outline-offset-3 outline-white" : grand ? "hover:brightness-125" : "brightness-60 grayscale hover:brightness-100 hover:grayscale-0",
        )}
      >
        {vedette && <PortraitJoueur large playerId={vedette.playerId} prenom={vedette.prenom} champion={vedette.championId} />}
        <span className="absolute inset-0 bg-linear-to-t from-black/85 to-transparent" />
        <span className="titre absolute bottom-1.5 left-2.5 text-2xl sm:text-4xl">{d}</span>
        {(grand || choisi) && (
          <span aria-hidden className="absolute right-2 bottom-1.5 hidden text-xs sm:block">
            {played.count} game{played.count > 1 ? "s" : ""}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <div className="px-3 pt-3 sm:px-6">
        {grand && (
          <div aria-hidden className="mb-1.5 grid grid-cols-7 gap-1.5 text-sm text-doux">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
        )}
        <div
          role="group"
          aria-label={`Calendrier d'${monthLabel(month).toLowerCase()}`}
          className={grand ? "grid grid-cols-7 gap-1.5" : "flex h-24 min-w-0 gap-[3px] overflow-x-auto"}
        >
          {calendarCells(month).map((d, i) => (d === null ? grand && <span key={`vide-${i}`} /> : jour(d)))}
        </div>
      </div>
      <Soiree
        key={selected}
        date={new Date(month.year, month.month - 1, selected)}
        day={days.get(selected)!}
        avant={rang > 0 ? () => choisir(joues[rang - 1]!) : undefined}
        apres={rang < joues.length - 1 ? () => choisir(joues[rang + 1]!) : undefined}
      />
    </>
  );
}

/** Une soirée : ses héros, puis ses Séries, chaque game à côté de ses clips. */
function Soiree({
  date,
  day,
  avant,
  apres,
}: {
  date: Date;
  day: { count: number; series: { series: Serie; games: Game[] }[] };
  avant?: () => void;
  apres?: () => void;
}) {
  const session = useQuery(sessionQuery);
  // « sv-SE » écrit une date locale en AAAA-MM-JJ, la forme attendue par l'API.
  const clips = $api.useQuery("get", "/clips", { params: { query: { soiree: date.toLocaleDateString("sv-SE"), taille: 200 } } });
  const [ouvert, setOuvert] = useState<{ fenetre: "lecteur" | "rattacher"; id: number } | null>(null);

  const games = day.series.flatMap((s) => s.games);
  const liste = clips.data?.items ?? [];
  const sansGame = liste.filter((c) => c.gameId === null);
  const ordre = [...games.flatMap((g) => liste.filter((c) => c.gameId === g.id)), ...sansGame];
  const clip = ordre.find((c) => c.id === ouvert?.id);

  const joueur = (id: number | undefined) => games.flatMap(joueursDe).find((p) => p.playerId === id);
  const mvp = lePlusVu(games.flatMap((g) => mvpDe(g)?.playerId ?? []));
  const honte = lePlusVu(games.flatMap((g) => g.dofd));
  const leMvp = joueur(mvp?.id);
  const leDofd = joueur(honte?.id);
  const image = games.map(mvpDe).find((p) => p?.playerId === mvp?.id)?.championId;
  const titre = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" });
  const nbSeries = day.series.filter((s) => s.series.seriesId !== 0).length;

  return (
    <section aria-label={date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}>
      <header className="scene relative mt-3 flex min-h-[320px] items-end overflow-hidden">
        <img src={image ? splashUrl(image) : splashUrl("Thresh", 2)} alt="" className="zoom-lent absolute inset-0 size-full object-cover object-[50%_18%]" />
        <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/50 to-transparent" />
        <div className="relative mx-auto flex w-full max-w-7xl flex-wrap items-end justify-between gap-8 px-4 pb-6 sm:px-6">
          <div>
            <p className="text-lg">
              {nbSeries > 0 && `${nbSeries} série${nbSeries > 1 ? "s" : ""}, `}
              {day.count} game{day.count > 1 ? "s" : ""}
              {liste.length > 0 && `, ${liste.length} clip${liste.length > 1 ? "s" : ""}`}
            </p>
            <h2 className="titre text-[clamp(64px,9vw,132px)] first-letter:uppercase">{titre}</h2>
          </div>
          <div className="flex flex-wrap gap-8">
            {leMvp && (
              <Link to="/joueurs/$playerId" params={{ playerId: String(leMvp.playerId) }} className="flex items-center gap-3">
                <span className="relative h-20 w-12 overflow-hidden rounded-md ring-2 ring-or">
                  <PortraitJoueur playerId={leMvp.playerId} prenom={leMvp.prenom} champion={image} />
                </span>
                <span>
                  <span className="text-or">MVP{mvp!.fois > 1 && `, ${mvp!.fois} fois`}</span>
                  <span className="titre block text-4xl">{leMvp.prenom}</span>
                </span>
              </Link>
            )}
            {leDofd && (
              <Link to="/joueurs/$playerId" params={{ playerId: String(leDofd.playerId) }} className="flex items-center gap-3">
                <Crottin className="size-14" />
                <span>
                  <span className="text-crottin">
                    {GROSSE_MERDE}
                    {honte!.fois > 1 && `, ${honte!.fois} fois`}
                  </span>
                  <span className="titre block text-4xl">{leDofd.prenom}</span>
                </span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <Page className="flex flex-col gap-12 pt-6 pb-0">
        {session.data && sansGame.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-or px-4 py-2 text-black">
            <span className="font-medium">Un clip de {c.auteurNom} cherche sa game. C'était laquelle ?</span>
            <span className="flex gap-2">
              <Button variant="ghost" className="text-black hover:bg-black/10 hover:text-black" onClick={() => setOuvert({ fenetre: "lecteur", id: c.id })}>
                Le regarder
              </Button>
              <Button className="bg-black text-white hover:bg-black/85" onClick={() => setOuvert({ fenetre: "rattacher", id: c.id })}>
                Choisir la game
              </Button>
            </span>
          </div>
        ))}
        {day.series.map(({ series: s, games: jouees }) => (
          <SerieDeLaSoiree key={s.seriesId} series={s} games={jouees} clips={liste} onClip={(id) => setOuvert({ fenetre: "lecteur", id })} />
        ))}
        <nav aria-label="Autres soirées" className="flex justify-between gap-2">
          <Button variant="outline" disabled={!avant} onClick={avant}>
            <ChevronLeftIcon />
            Soirée d'avant
          </Button>
          <Button variant="outline" disabled={!apres} onClick={apres}>
            Soirée d'après
            <ChevronRightIcon />
          </Button>
        </nav>
      </Page>
      {ouvert?.fenetre === "lecteur" && clip && (
        <Lecteur
          clip={clip}
          ordre={ordre}
          onChoisir={(c) => setOuvert({ fenetre: "lecteur", id: c.id })}
          onChanger={() => setOuvert({ fenetre: "rattacher", id: clip.id })}
          onFermer={() => setOuvert(null)}
        />
      )}
      {ouvert?.fenetre === "rattacher" && clip && session.data && <FenetreDeRattachement clip={clip} onFermer={() => setOuvert(null)} />}
    </section>
  );
}

function SerieDeLaSoiree({ series, games, clips, onClip }: { series: Serie; games: Game[]; clips: Clip[]; onClip: (id: number) => void }) {
  // seriesId 0 : games enregistrées sans Série.
  const horsSerie = series.seriesId === 0;
  const titre = horsSerie ? "Games hors série" : `Série BO${series.format}`;
  const score = seriesScore(series.games);

  return (
    <article aria-label={titre} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="titre text-5xl">{titre}</h3>
        {!horsSerie && (
          <p className="flex items-end gap-4">
            {series.outcome && <span className="text-doux">{outcomeLabel({ outcome: series.outcome, winningTeam: series.winningTeam })}</span>}
            <span aria-label="Score de la série" className="titre text-5xl">
              <span className={cn(score.a < score.b && "text-doux")}>{score.a}</span> – <span className={cn(score.b < score.a && "text-doux")}>{score.b}</span>
            </span>
          </p>
        )}
      </div>
      <ol className="flex flex-col gap-2">
        {games.map((g) => {
          const lesSiens = clips.filter((c) => c.gameId === g.id);
          return (
            <li key={g.id} className="grid items-stretch gap-2 lg:grid-cols-[1fr_260px]">
              <LigneDeGame game={g} index={series.games.indexOf(g) + 1} />
              {lesSiens[0] ? (
                <button
                  type="button"
                  aria-label={`Lire le clip de ${lesSiens[0].auteurNom}`}
                  onClick={() => onClip(lesSiens[0]!.id)}
                  className="scene group relative min-h-28 overflow-hidden rounded-xl text-left"
                >
                  <ClipMiniature clipId={lesSiens[0].id} className="absolute inset-0 size-full rounded-none" />
                  <span className="absolute inset-0 bg-linear-to-t from-black/90 to-black/10" />
                  <span className="absolute inset-x-3 bottom-2.5">
                    <span className="block truncate font-semibold">Clip de {lesSiens[0].auteurNom}</span>
                    {lesSiens.length > 1 && <span className="text-sm text-zinc-200">et {lesSiens.length - 1} de plus</span>}
                  </span>
                </button>
              ) : (
                <span className="hidden items-center justify-center rounded-xl text-sm text-doux lg:flex">Pas de clip</span>
              )}
            </li>
          );
        })}
      </ol>
    </article>
  );
}

function LigneDeGame({ game, index }: { game: Game; index: number }) {
  const winner = gameWinner(game);
  const mvp = mvpDe(game);
  const bleu = game.teamASide === "red" ? "B" : "A";
  return (
    <Link
      to="/games/$gameId"
      params={{ gameId: String(game.id) }}
      aria-label={`Game ${index} · #${game.id}`}
      className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-plan p-4 transition-colors hover:bg-plan2"
    >
      <span className="w-20">
        <span className="titre block text-3xl">Game {index}</span>
        <span className="chiffre text-sm text-doux">{new Date(game.playedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
      </span>
      <span className="flex flex-1 basis-80 flex-wrap items-center gap-3">
        {(["A", "B"] as const).map((equipe) => (
          <span key={equipe} className="contents">
            {equipe === "B" && <span className="titre text-2xl text-doux">vs</span>}
            <span
              role="group"
              aria-label={`Équipe ${equipe} · ${equipe === bleu ? "Blue" : "Red"} side`}
              className={cn("flex gap-1 border-b-4 pb-1.5", winner === equipe ? "border-vert" : "border-transparent", winner && winner !== equipe && "opacity-45")}
            >
              {trierParRole(equipe === "A" ? game.teamA : game.teamB).map((p) => (
                <JoueurDeGame key={p.playerId} joueur={p} honte={game.dofd.includes(p.playerId)} />
              ))}
            </span>
          </span>
        ))}
      </span>
      <span className="flex flex-col gap-0.5 text-sm text-doux">
        {game.match?.durationSeconds != null && (
          <span className="chiffre flex items-center gap-1.5 text-white">
            <ClockIcon aria-hidden className="size-3.5" />
            {dureeLabel(game.match.durationSeconds)}
          </span>
        )}
        <span className={cn(winner && "sr-only")}>{winner ? `Équipe ${winner} gagne` : "En attente"}</span>
        {mvp && <span>MVP {mvp.prenom}</span>}
      </span>
    </Link>
  );
}

function JoueurDeGame({ joueur, honte }: { joueur: Participant; honte: boolean }) {
  const champions = useChampions();
  const role = roleJoue(joueur);
  const champion = champions.data?.find((c) => c.id === joueur.championId);
  return (
    <span data-testid="joueur-de-game" className="relative flex w-12 flex-col items-center gap-1">
      <span className="relative size-11 overflow-hidden rounded-md">
        {champion ? <img src={champion.imageUrl} alt={champion.name} className="size-full object-cover" /> : <PortraitJoueur playerId={joueur.playerId} prenom={joueur.prenom} />}
      </span>
      {role && (
        <span className="absolute top-7 -right-0.5 flex rounded bg-fond p-0.5">
          <IconeRole role={role} className="size-3.5" />
        </span>
      )}
      {honte && (
        <span title={GROSSE_MERDE} className="absolute -top-2 -left-1">
          <Crottin className="size-5" />
          <span className="sr-only">{GROSSE_MERDE}</span>
        </span>
      )}
      <span className="w-full truncate text-center text-xs">{joueur.prenom}</span>
    </span>
  );
}

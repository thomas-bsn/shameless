import { keepPreviousData } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ChevronDownIcon,
  CoinsIcon,
  CrosshairIcon,
  HandshakeIcon,
  type LucideIcon,
  MedalIcon,
  RouteIcon,
  StarIcon,
  SwordsIcon,
  TrendingUpIcon,
  TrophyIcon,
  UsersIcon,
} from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { AvatarJoueur } from "@/components/avatar-joueur";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";
import { BadgeDeTitre } from "@/components/icones-de-jeu/badge-de-titre";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { LigneDeGame } from "@/components/ligne-de-game";
import { Page } from "@/components/page";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { ErrorAlert } from "@/components/query-state";
import { LogoDuCost, RankIcon } from "@/components/rank";
import { Seg } from "@/components/seg";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { reduireLesAnimations } from "@/lib/anime";
import { costTier, points } from "@/lib/cost";
import { useChampions } from "@/lib/draft-champions-queries";
import { avancee, COST_MAX, COST_MIN, COURBE, decimalLabel, entierLabel, pointsDeLaCourbe, pourcentLabel, yDuCost } from "@/lib/fiche";
import { posteLabel } from "@/lib/game";
import { splashUrl } from "@/lib/images-de-champion";
import { rankLabel, roleDeJeu, roleLabel } from "@/lib/ranks";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Fiche = Schemas["FicheJoueur"];
type Stats = Schemas["StatsDeCustoms"];

const GRADUATIONS = Array.from({ length: COST_MAX - COST_MIN + 1 }, (_, i) => COST_MIN + i);


type Filtres = {
  role: Schemas["Role"];
  regroupement: Schemas["Regroupement"];
  serieId: number | undefined;
  champion: string | undefined;
  resultat: Schemas["ResultatFiltre"];
};

const FILTRES_PAR_DEFAUT: Filtres = {
  role: null,
  regroupement: "Soiree",
  serieId: undefined,
  champion: undefined,
  resultat: null,
};

const winrateClass = (winrate: number | null) =>
  winrate == null ? "text-doux" : winrate >= 55 ? "text-vert" : winrate < 45 ? "text-rouge" : "";

/** La fiche publique : ouverture plein écran, puis colonnes, résumé, filtres et liste de games, tirés d'une seule fiche filtrée. */
export function FichePublique({ player }: { player: Schemas["PlayerDto"] }) {
  const contenu = useRef<HTMLDivElement>(null);
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_PAR_DEFAUT);
  const fiche = $api.useQuery(
    "get",
    "/players/{playerId}/fiche",
    {
      params: {
        path: { playerId: player.id },
        query: {
          regroupement: filtres.regroupement,
          role: filtres.role ?? undefined,
          serieId: filtres.serieId,
          champion: filtres.champion,
          resultat: filtres.resultat ?? undefined,
        },
      },
    },
    { placeholderData: keepPreviousData },
  );

  return (
    <div className="fiche-joueur">
      <OuvertureDuJoueur
        player={player}
        fiche={fiche.data}
        onDescendre={(top) => {
          window.scrollTo({ top, behavior: reduireLesAnimations() ? "auto" : "smooth" });
          contenu.current?.focus({ preventScroll: true });
        }}
      />
      <div ref={contenu} tabIndex={-1} role="group" aria-label="Ses stats et ses games" className="contenu outline-none">
      <Page className="pt-2">
      {fiche.isPending ? (
        <div className="flex flex-col gap-3">
          <RangDuJoueur player={player} />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : fiche.isError ? (
        <div className="flex flex-col gap-3">
          <RangDuJoueur player={player} />
          <ErrorAlert error={fiche.error} />
        </div>
      ) : (
        <div className="grid items-start gap-x-5 gap-y-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <RangDuJoueur player={player} />
            <Section icone={TrendingUpIcon} titre="Cost, mois par mois">
              <CourbeDuCost playerId={player.id} />
            </Section>
            <PerformanceParChampion
              champions={fiche.data.champions}
              choisi={filtres.champion}
              onChoisir={(champion) => setFiltres({ ...filtres, champion: filtres.champion === champion ? undefined : champion })}
            />
            <PerformanceParRole roles={fiche.data.roles} />
            <JoueAvec coequipiers={fiche.data.joueAvec} />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <ResumeDesDernieresGames resume={fiche.data.resume} />
            <StatsEnCustoms stats={fiche.data.stats} />
            <h2 className="titre mt-3 text-3xl">Ses games</h2>
            <BarreDeFiltres filtres={filtres} onChange={setFiltres} fiche={fiche.data} />
            <ListeDesGames groupes={fiche.data.liste} regroupement={filtres.regroupement} />
          </div>
        </div>
      )}
      </Page>
      </div>
    </div>
  );
}

/**
 * L'ouverture plein écran : bannière, identité, liens, cost et titre de LA GROSSE MERDE. Au défilement elle se replie en
 * un bandeau qui reste en haut avec la photo, le nom et le cost ; la mise en scène est dans index.css, pilotée par --p.
 */
function OuvertureDuJoueur({
  player,
  fiche,
  onDescendre,
}: {
  player: Schemas["PlayerDto"];
  fiche?: Fiche;
  onDescendre: (top: number) => void;
}) {
  const role = roleDeJeu(player.mainRole);
  const tier = costTier(player.currentCost);
  const ouverture = useRef<HTMLElement>(null);
  const distance = useRef(0);

  useLayoutEffect(() => {
    const el = ouverture.current!;
    // La taille du nom dépend de sa longueur : un prénom très long rétrécit au lieu de déborder.
    el.style.setProperty("--n", String(Math.max(1, player.prenom.length)));
    const suivre = () => {
      const p = reduireLesAnimations() ? 0 : avancee(window.scrollY, distance.current);
      el.style.setProperty("--p", p.toFixed(4));
      // Effacés, les liens ne doivent plus se cliquer ni prendre le focus.
      el.toggleAttribute("data-replie", p > 0.34);
    };
    const mesurer = () => {
      distance.current = el.offsetHeight - (parseFloat(getComputedStyle(el).getPropertyValue("--b")) || 0);
      suivre();
    };
    mesurer();
    window.addEventListener("scroll", suivre, { passive: true });
    window.addEventListener("resize", mesurer);
    return () => {
      window.removeEventListener("scroll", suivre);
      window.removeEventListener("resize", mesurer);
    };
  }, [player.prenom]);

  return (
    <header ref={ouverture} className="ouverture scene">
      {player.banniereUrl ? (
        <img src={player.banniereUrl} alt="" className="fresque portrait object-[50%_22%]" />
      ) : (
        <PortraitJoueur large playerId={player.id} prenom={player.prenom} champion={fiche?.champions[0]?.championId} className="fresque object-[50%_22%]" />
      )}
      <div className="ombre" />
      <div className="bas">
        <div className="moi">
          <AvatarJoueur prenom={player.prenom} avatarUrl={player.avatarUrl} className="photo" />
          <div className="nom">
            <h1 className="titre">{player.prenom}</h1>
          </div>
          <div className="infos effacable">
            {role && (
              <span className="flex shrink-0 items-center gap-2">
                <IconeRole role={role} className="size-7" />
                <span>{roleLabel(player.mainRole)}</span> <span>principal</span>
              </span>
            )}
            <span className="min-w-0 truncate text-zinc-300">{player.riotId}</span>
            <LienProfil
              href={`https://dpm.lol/${encodeURIComponent(player.riotId.replace("#", "-"))}`}
              label="Profil dpm.lol"
              logo="/logos/dpm.svg"
            >
              dpm.lol
            </LienProfil>
            {fiche?.discord && (
              <LienProfil href={`https://discord.com/users/${fiche.discord.discordId}`} label="Profil Discord" logo="/logos/discord.svg">
                Discord
              </LienProfil>
            )}
          </div>
        </div>
        <div className="rail">
          <div className="cote">
            {/* Sa place est gardée pendant le chargement, pour que le nom ne change pas de taille. */}
            <div role={fiche && "group"} aria-label={fiche && "Titres"} className={cn("merde flex flex-col items-center", !fiche && "invisible")}>
              <Crottin className="size-10" />
              <span className="titre text-3xl">{fiche?.titres.dofd}</span>
              <span className="text-sm whitespace-nowrap text-crottin">{GROSSE_MERDE}</span>
            </div>
            <div className="flex items-end gap-3">
              <LogoDuCost tier={tier} className="grade" />
              <span className="titre pb-2 text-3xl whitespace-nowrap sm:text-4xl">
                <span className={costTierTexte[tier]}>{tier}</span> • <span>{points(player.currentCost)}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
      <button type="button" className="voir effacable" onClick={() => onDescendre(distance.current)}>
        Ses stats et ses games <ChevronDownIcon aria-hidden className="size-5" />
      </button>
    </header>
  );
}

/** Un logo cliquable vers le profil du joueur sur un site externe, dans un nouvel onglet. */
function LienProfil({ href, label, logo, children }: { href: string; label: string; logo: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-black/60 pr-3 pl-1.5 text-base font-medium hover:bg-black"
    >
      <img src={logo} alt="" className="size-7" />
      {children}
    </a>
  );
}

/** Le rang Solo, puis le peak déclaré et le rang Flex. */
function RangDuJoueur({ player }: { player: Schemas["PlayerDto"] }) {
  return (
    <Section icone={MedalIcon} titre="Classé Solo">
      <div className="flex items-center gap-4">
        <RankIcon tier={player.rankTier} className="size-16" />
        <p className="titre text-3xl">{rankLabel(player.rankTier, player.rankDivision, player.lp)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-[15px]">
        <div>
          <dt className="text-doux">Peak</dt>
          <dd>{player.peakTier ? rankLabel(player.peakTier, player.peakDivision, player.peakLp) : "non renseigné"}</dd>
          {player.peakTier && player.peakSeason && <dd className="text-doux">{player.peakSeason}</dd>}
        </div>
        <div>
          <dt className="text-doux">Flex</dt>
          <dd>{player.flexRankTier ? rankLabel(player.flexRankTier, player.flexRankDivision, player.flexLp) : "non renseigné"}</dd>
        </div>
      </dl>
    </Section>
  );
}

const NB_CHAMPIONS_VISIBLES = 3;

/** Ses champions, du plus joué au moins joué ; en choisir un filtre la liste de ses games. */
function PerformanceParChampion({
  champions,
  choisi,
  onChoisir,
}: {
  champions: Fiche["champions"];
  choisi: string | undefined;
  onChoisir: (championId: string) => void;
}) {
  const catalogue = useChampions().data ?? [];
  const [tous, setTous] = useState(false);
  const visibles = tous ? champions : champions.slice(0, NB_CHAMPIONS_VISIBLES);
  return (
    <Section icone={SwordsIcon} titre="Performance par champion">
      {champions.length === 0 && <p className="text-doux">Aucun champion joué.</p>}
      <ul className="flex flex-col gap-1.5">
        {visibles.map((c) => {
          const nom = catalogue.find((x) => x.id === c.championId)?.name ?? c.championId;
          return (
            <li key={c.championId} aria-label={nom}>
              <button
                type="button"
                aria-pressed={choisi === c.championId}
                onClick={() => onChoisir(c.championId)}
                className={cn("scene group relative flex h-16 w-full items-end overflow-hidden rounded-lg p-3 text-left", choisi === c.championId && "ring-2 ring-white")}
              >
                <img src={splashUrl(c.championId)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_22%] transition duration-700 group-hover:scale-110" />
                <span className="absolute inset-0 bg-linear-to-r from-black/90 via-black/60 to-black/40" />
                <span className="relative flex w-full items-end justify-between gap-3">
                  <span className="min-w-0">
                    <span className="titre block truncate text-2xl">{nom}</span>
                    <span className="text-sm text-zinc-200">
                      {decimalLabel(c.stats.kda)} KDA, {decimalLabel(c.stats.csParMinute)} CS/m
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={cn("block text-lg font-semibold", winrateClass(c.stats.winrate))}>{pourcentLabel(c.stats.winrate)}</span>
                    <span className="text-sm text-zinc-200">{c.stats.gamesJouees} games</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {champions.length > NB_CHAMPIONS_VISIBLES && !tous && (
        <Button variant="outline" className="self-start" onClick={() => setTous(true)}>
          Tous les champions
        </Button>
      )}
    </Section>
  );
}

function PerformanceParRole({ roles }: { roles: Fiche["roles"] }) {
  const total = Math.max(1, roles.reduce((somme, r) => somme + r.stats.gamesJouees, 0));
  return (
    <Section icone={RouteIcon} titre="Performance par rôle">
      {roles.length === 0 ? (
        <p className="text-doux">Aucun rôle connu.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {roles.map((r) => {
            const nom = posteLabel(r.role) ?? "Rôle inconnu";
            return (
              <li key={nom} aria-label={nom} className="flex items-center gap-3">
                {r.role ? <IconeRole role={r.role} className="size-5" /> : <span className="size-5" />}
                <span className="w-16">{nom}</span>
                <progress
                  aria-hidden
                  value={r.stats.gamesJouees}
                  max={total}
                  className="h-1.5 min-w-0 flex-1 appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-white [&::-webkit-progress-bar]:bg-fond [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-white"
                />
                <span className="text-sm text-doux">{r.stats.gamesJouees} games</span>
                <span className={cn("chiffre w-12 text-right font-semibold", winrateClass(r.stats.winrate))}>{pourcentLabel(r.stats.winrate)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function JoueAvec({ coequipiers }: { coequipiers: Fiche["joueAvec"] }) {
  return (
    <Section icone={HandshakeIcon} titre="Joué avec">
      {coequipiers.length === 0 ? (
        <p className="text-doux">Personne pour l'instant.</p>
      ) : (
        <ul className="flex flex-col">
          {coequipiers.map((c) => (
            <li key={c.playerId}>
              <Link to="/joueurs/$playerId" params={{ playerId: String(c.playerId) }} className="-mx-2 flex items-center gap-3 rounded-lg p-2 hover:bg-plan2">
                <span className="relative size-11 shrink-0 overflow-hidden rounded-md">
                  <PortraitJoueur playerId={c.playerId} prenom={c.prenom} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.prenom}</span>
                  <span className="text-sm text-doux">{c.parties} games</span>
                </span>
                <span className="text-right">
                  <span className={cn("block font-semibold", winrateClass(c.winrate))}>{pourcentLabel(c.winrate)}</span>
                  <span className="text-sm text-doux">
                    {c.victoires} V – {c.defaites} D
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Une jauge en demi-cercle : la part de victoires en bleu, le reste en rouge. */
function JaugeDeWinrate({ winrate }: { winrate: number | null }) {
  const arc = "M12 76 A63 63 0 0 1 138 76";
  return (
    <svg width="150" height="84" viewBox="0 0 150 84" role="img" aria-label={winrate == null ? "Winrate inconnu" : `Winrate ${Math.round(winrate)} pour cent`}>
      <path d={arc} pathLength={100} fill="none" strokeWidth={12} className={winrate == null ? "stroke-gris" : "stroke-rouge"} />
      {winrate != null && winrate > 0 && (
        <path d={arc} pathLength={100} fill="none" strokeWidth={12} strokeDasharray={`${winrate} 100`} className="stroke-bleu" />
      )}
      <text x="75" y="64" textAnchor="middle" className="titre fill-white text-[32px]">
        {pourcentLabel(winrate)}
      </text>
    </svg>
  );
}

function ResumeDesDernieresGames({ resume }: { resume: Fiche["resume"] }) {
  const catalogue = useChampions().data ?? [];
  const titres = [
    ["MVP", resume.meilleuresPerfs],
    ["ACE", resume.aces],
    ["DOFD", resume.dofd],
  ] as const;
  return (
    <section aria-label="30 dernières games" className="flex flex-wrap items-center justify-between gap-x-5 gap-y-6 rounded-xl bg-plan p-4">
      <JaugeDeWinrate winrate={resume.winrate} />
      <div>
        <h2 className="titre text-3xl">30 dernières games</h2>
        <p className="text-doux">
          {resume.victoires} V – {resume.defaites} D
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {titres.map(([titre, nombre]) => (
            <span key={titre} className="inline-flex items-center gap-1.5">
              <BadgeDeTitre titre={titre} />× {nombre}
            </span>
          ))}
        </div>
      </div>
      <dl className="flex gap-5">
        {[
          ["KDA moyen", decimalLabel(resume.kda)],
          ["Note moyenne", entierLabel(resume.noteMoyenne)],
        ].map(([nom, valeur]) => (
          <div key={nom}>
            <dt className="text-sm text-doux">{nom}</dt>
            <dd className="titre text-4xl">{valeur}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex gap-3">
        {resume.topChampions.map((c) => {
          const nom = catalogue.find((x) => x.id === c.championId)?.name ?? c.championId;
          return (
            <li key={c.championId} aria-label={nom} className="flex flex-col items-center gap-0.5 text-sm">
              <IconeChampion championId={c.championId} className="size-12 rounded-lg" />
              <strong>{pourcentLabel(c.winrate)}</strong>
              <span className="text-doux">{c.games} games</span>
              <span className="text-doux">{decimalLabel(c.kda)} KDA</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const TOUS = "Tous";
const ROLES_FILTRABLES = (["Top", "Jungle", "Mid", "Adc", "Support"] as const).map(
  (role) =>
    [
      role,
      <>
        <IconeRole role={role} decoratif className="size-5 in-aria-pressed:invert" />
        <span className="sr-only">{posteLabel(role)}</span>
      </>,
    ] as const,
);

const REGROUPEMENTS = [
  ["Soiree", "Soirée"],
  ["Jour", "Jour"],
  ["Plat", "Aucun"],
] as const;

function BarreDeFiltres({
  filtres,
  onChange,
  fiche,
}: {
  filtres: Filtres;
  onChange: (filtres: Filtres) => void;
  fiche: Fiche;
}) {
  const catalogue = useChampions().data ?? [];
  const series = [...new Set(fiche.games.map((g) => g.seriesId).filter((id): id is number => id != null))];
  const maj = (partiel: Partial<Filtres>) => onChange({ ...filtres, ...partiel });
  return (
    <div role="group" aria-label="Filtres de la liste" className="filtres flex flex-wrap items-center gap-1.5">
      <Seg
        label="Rôle"
        options={[[TOUS, TOUS], ...ROLES_FILTRABLES]}
        valeur={filtres.role ?? TOUS}
        onChange={(role) => maj({ role: role === TOUS ? null : role })}
      />
      <span aria-hidden className="mx-1 h-6 w-px bg-trait" />
      <Seg label="Regroupement" options={REGROUPEMENTS} valeur={filtres.regroupement ?? "Soiree"} onChange={(regroupement) => maj({ regroupement })} />
      <select
        aria-label="Série"
        className="champ-saisie"
        value={filtres.serieId ?? ""}
        onChange={(e) => maj({ serieId: e.target.value ? Number(e.target.value) : undefined })}
      >
        <option value="">Toutes les séries</option>
        {series.map((id) => (
          <option key={id} value={id}>
            Série {id}
          </option>
        ))}
      </select>
      <select aria-label="Champion" className="champ-saisie" value={filtres.champion ?? ""} onChange={(e) => maj({ champion: e.target.value || undefined })}>
        <option value="">Tous les champions</option>
        {fiche.champions.map((c) => (
          <option key={c.championId} value={c.championId}>
            {catalogue.find((x) => x.id === c.championId)?.name ?? c.championId}
          </option>
        ))}
      </select>
      <select
        aria-label="Résultat"
        className="champ-saisie"
        value={filtres.resultat ?? ""}
        onChange={(e) => maj({ resultat: (e.target.value || null) as Filtres["resultat"] })}
      >
        <option value="">Tous les résultats</option>
        <option value="Victoire">Victoires</option>
        <option value="Defaite">Défaites</option>
      </select>
      <Button variant="ghost" onClick={() => onChange(FILTRES_PAR_DEFAUT)}>
        Réinitialiser
      </Button>
    </div>
  );
}

const jourCourt = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function titreDuGroupe(groupe: Fiche["liste"][number], regroupement: Schemas["Regroupement"]): string | null {
  const premiere = groupe.games[0];
  if (regroupement === "Soiree") {
    return groupe.soireeId != null && premiere ? `Soirée du ${jourCourt(premiere.playedAt)}` : "Hors soirée";
  }
  if (regroupement === "Jour" && groupe.jour) return jourCourt(`${groupe.jour}T12:00:00Z`);
  return null;
}

function ListeDesGames({
  groupes,
  regroupement,
}: {
  groupes: Fiche["liste"];
  regroupement: Schemas["Regroupement"];
}) {
  if (groupes.length === 0) return <p className="text-doux">Aucune game.</p>;
  return (
    <div className="flex flex-col gap-4">
      {groupes.map((groupe, i) => {
        const titre = titreDuGroupe(groupe, regroupement);
        const notes = groupe.games.flatMap((g) => (g.performance ? [g.performance.note] : []));
        const victoires = groupe.games.filter((g) => g.victoire).length;
        return (
          <section key={`${groupe.soireeId}-${groupe.jour}-${i}`} role="group" aria-label={titre ?? "Games"} className="flex flex-col gap-2">
            {titre && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <h3 className="text-lg font-semibold">{titre}</h3>
                <ul aria-label="Bilan" className="flex flex-wrap items-center gap-x-4 text-sm text-doux">
                  {[
                    `Note moy. ${notes.length ? Math.round(notes.reduce((a, b) => a + b, 0) / notes.length) : "–"}`,
                    pluriel(victoires, "victoire"),
                    pluriel(groupe.games.length - victoires, "défaite"),
                  ].map((texte) => (
                    <li key={texte}>
                      {texte}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ul className="flex flex-col gap-2">
              {groupe.games.map((g) => (
                <li key={g.gameId}>
                  <LigneDeGame game={g} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Section({ titre, icone: Icone, children }: { titre: string; icone: LucideIcon; children: ReactNode }) {
  return (
    <section aria-label={titre} className="flex flex-col gap-3 rounded-xl bg-plan p-4">
      <h2 className="titre flex items-center gap-2.5 text-2xl">
        <Icone aria-hidden className="size-5 text-doux" />
        {titre}
      </h2>
      {children}
    </section>
  );
}

function StatsEnCustoms({ stats }: { stats: Stats }) {
  const tuiles: Array<[string, string, LucideIcon]> = [
    [pourcentLabel(stats.winrate), "winrate", TrophyIcon],
    [decimalLabel(stats.kda), "KDA", SwordsIcon],
    [decimalLabel(stats.csParMinute), "CS par minute", CoinsIcon],
    [pourcentLabel(stats.participationAuxKills), "participation aux kills", UsersIcon],
    [entierLabel(stats.degatsParMinute), "dégâts par minute", CrosshairIcon],
    [entierLabel(stats.noteMoyenne), "Note moyenne", StarIcon],
  ];
  return (
    <Section icone={TrophyIcon} titre={`Stats en customs, ${stats.gamesJouees} games`}>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
        {tuiles.map(([valeur, libelle, Icone]) => (
          <div key={libelle} className="flex flex-col gap-1">
            <dd className="titre order-1 text-4xl">{valeur}</dd>
            <dt className="order-2 flex items-start gap-1.5 text-sm text-doux first-letter:uppercase">
              <Icone aria-hidden className="mt-0.5 size-4 shrink-0" />
              {libelle}
            </dt>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** La courbe du cost mois par mois d'un Joueur (réutilisée par le Profil). */
export function CourbeDuCost({ playerId }: { playerId: number }) {
  const historique = $api.useQuery("get", "/players/{playerId}/cost/historique", { params: { path: { playerId } } });
  const courbe = historique.data ? pointsDeLaCourbe(historique.data.mois) : [];
  const description = `Cost mois par mois : ${courbe.map((p) => `${p.libelle} ${decimalLabel(p.cost, 2)}`).join(", ")}`;

  return (
    <>
      {historique.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : historique.isError ? (
        <ErrorAlert error={historique.error} />
      ) : courbe.length === 0 ? (
        <p className="text-doux">Pas encore d'historique de cost.</p>
      ) : (
        <svg
          role="img"
          aria-label={description}
          viewBox={`0 0 ${COURBE.largeur} ${COURBE.hauteur}`}
          className="h-auto w-full text-white"
        >
          {GRADUATIONS.map((g) => (
            <g key={g}>
              <line
                x1={COURBE.gauche}
                x2={COURBE.largeur - COURBE.droite}
                y1={yDuCost(g)}
                y2={yDuCost(g)}
                className="stroke-trait"
                strokeWidth={1}
              />
              <text x={COURBE.gauche - 8} y={yDuCost(g)} textAnchor="end" dominantBaseline="middle" className="fill-doux text-[14px]">
                {g}
              </text>
            </g>
          ))}
          <polyline
            fill="none"
            className="stroke-current"
            strokeWidth={3}
            strokeLinejoin="round"
            points={courbe.map((p) => `${p.x},${p.y}`).join(" ")}
          />
          {courbe.map((p, i) => (
            <g key={p.mois + i}>
              <circle cx={p.x} cy={p.y} r={i === courbe.length - 1 ? 5 : 3.5} className="fill-current" />
              <text x={p.x} y={COURBE.hauteur - 8} textAnchor="middle" className="fill-doux text-[14px]">
                {p.mois}
              </text>
            </g>
          ))}
        </svg>
      )}
    </>
  );
}

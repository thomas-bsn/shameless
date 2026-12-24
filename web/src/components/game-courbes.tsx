import { useCallback, useId, useState } from "react";
import type { Schemas } from "@/api/client";
import type { Participant, Side } from "@/components/game-equipe-table";
import { sidesOf } from "@/components/game-scoreboard";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { IconeObjectifSvg, type Objectif } from "@/components/icones-de-jeu/icone-objectif";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import {
  type Chronologie,
  courbeDeGroupe,
  ecart,
  horloge,
  type Metrique,
  METRIQUES,
  metrique,
  type Nature,
  NATURE_LABEL,
  natureDe,
  type PointDeCourbe,
  signeLabel,
  traceLisse,
} from "@/lib/courbes";
import { nombreLabel } from "@/lib/game";
import { sideBorderClass } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Recap = Schemas["GameRecapResponse"];

const TRAIT: Record<Side, string> = { blue: "stroke-bleu", red: "stroke-rouge" };
const AIRE: Record<Side, string> = { blue: "fill-bleu/25", red: "fill-rouge/25" };
const POINT: Record<Side, string> = { blue: "fill-bleu", red: "fill-rouge" };
const TEXTE: Record<Side, string> = { blue: "text-bleu", red: "text-rouge" };

/** La nature d'une série : réel, estimé ou indisponible. */
function PastilleDeNature({ nature }: { nature: Nature }) {
  return (
    <span className={"text-xs font-normal opacity-70"}>
      {NATURE_LABEL[nature]}
    </span>
  );
}

interface Trace {
  cote: Side;
  points: PointDeCourbe[];
}

interface Cadre {
  largeur: number;
  hauteur: number;
  gauche: number;
  droite: number;
  haut: number;
  bas: number;
}

const GRAND: Cadre = { largeur: 800, hauteur: 340, gauche: 52, droite: 12, haut: 40, bas: 30 };
const PETIT: Cadre = { largeur: 220, hauteur: 84, gauche: 2, droite: 8, haut: 10, bas: 16 };

/** Le repère d'un graphe : du temps (en secondes) vers x, de la valeur vers y. */
function repere(cadre: Cadre, tMax: number, bas: number, haut: number) {
  const x = (t: number) =>
    tMax <= 0 ? cadre.gauche : cadre.gauche + (t / tMax) * (cadre.largeur - cadre.gauche - cadre.droite);
  const etendue = haut - bas || 1;
  const y = (v: number) =>
    cadre.hauteur - cadre.bas - ((v - bas) / etendue) * (cadre.hauteur - cadre.haut - cadre.bas);
  return { x, y };
}

/** Les traits discrets d'un graphe : l'axe du bas, une ligne intermédiaire et, si on les demande, leurs valeurs. */
function Grille({
  cadre,
  y,
  valeurs,
  etiquettes,
  zero,
}: {
  cadre: Cadre;
  y: (v: number) => number;
  valeurs: number[];
  etiquettes?: (v: number) => string;
  zero?: number;
}) {
  return (
    <g>
      {valeurs.map((v) => (
        <g key={v}>
          <line
            x1={cadre.gauche}
            x2={cadre.largeur - cadre.droite}
            y1={y(v)}
            y2={y(v)}
            className={v === zero ? "stroke-doux" : "stroke-trait"}
            strokeDasharray={v === zero ? "4 4" : undefined}
          />
          {etiquettes && (
            <text x={cadre.gauche - 6} y={y(v) + 4} textAnchor="end" className="fill-doux text-[13px]">
              {etiquettes(v)}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

/** Une courbe lissée, son aire jusqu'à la ligne de base, et un point sur la dernière valeur. */
function Courbe({
  trace,
  x,
  y,
  base,
  aire,
  epaisseur,
  rayon,
  sansPoint = false,
}: {
  trace: Trace;
  x: (t: number) => number;
  y: (v: number) => number;
  base: number;
  aire: boolean;
  epaisseur: number;
  rayon: number;
  sansPoint?: boolean;
}) {
  const xy = trace.points.map((p): [number, number] => [x(p.t), y(p.v)]);
  const dernier = xy[xy.length - 1];
  if (!dernier) return null;
  const premier = xy[0];
  const ligne = traceLisse(xy);
  return (
    <g>
      {aire && xy.length > 1 && (
        <path d={`${ligne} L${dernier[0]} ${base} L${premier[0]} ${base} Z`} className={cn("stroke-none", AIRE[trace.cote])} />
      )}
      {xy.length > 1 && (
        <path
          d={ligne}
          fill="none"
          strokeWidth={epaisseur}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={TRAIT[trace.cote]}
        />
      )}
      {!sansPoint && <circle cx={dernier[0]} cy={dernier[1]} r={rayon} className={cn("stroke-none", POINT[trace.cote])} />}
    </g>
  );
}

/** La largeur réelle d'une boîte : le graphe se redessine à sa taille, ses textes restent lisibles sur téléphone. */
function useLargeur() {
  const [largeur, setLargeur] = useState(GRAND.largeur);
  const mesurer = useCallback((boite: HTMLDivElement | null) => {
    if (!boite || typeof ResizeObserver === "undefined") return;
    const observateur = new ResizeObserver(([entree]) => entree && setLargeur(Math.max(280, entree.contentRect.width)));
    observateur.observe(boite);
    return () => observateur.disconnect();
  }, []);
  return [largeur, mesurer] as const;
}

const OBJECTIFS: Record<string, { nom: string; objectif: Objectif }> = {
  dragon: { nom: "Dragon", objectif: "dragon" },
  herald: { nom: "Héraut", objectif: "heraut" },
  baron: { nom: "Baron", objectif: "baron" },
  turret: { nom: "Tourelle", objectif: "tourelle" },
  inhibitor: { nom: "Inhibiteur", objectif: "inhibiteur" },
};

const COTE_LABEL: Record<Side, string> = { blue: "bleu", red: "rouge" };
const COTE_EQUIPE: Record<Side, string> = { blue: "bleue", red: "rouge" };

/** L'infobulle d'un marqueur, dessinée au-dessus du reste du graphe et gardée dans ses bords. */
function Infobulle({ id, texte, cx, cy, largeurGraphe }: { id: string; texte: string; cx: number; cy: number; largeurGraphe: number }) {
  const largeur = texte.length * 7.2 + 16;
  const gauche = Math.min(Math.max(cx - largeur / 2, 2), largeurGraphe - largeur - 2);
  return (
    <g id={id} role="tooltip" className="pointer-events-none">
      <rect x={gauche} y={cy + 14} width={largeur} height={22} rx={4} className="fill-plan2 stroke-trait" />
      <text x={gauche + largeur / 2} y={cy + 29} textAnchor="middle" className="fill-white text-[13px]">
        {texte}
      </text>
    </g>
  );
}

/** Les marqueurs d'objectifs : un trait vertical à l'heure exacte et une pastille portant le logo, avec une infobulle au survol et au focus. */
function Marqueurs({
  evenements,
  tMax,
  cadre,
  x,
}: {
  evenements: Chronologie["evenements"];
  tMax: number;
  cadre: Cadre;
  x: (t: number) => number;
}) {
  const idInfobulle = useId();
  const [actif, activer] = useState<string | null>(null);
  const marqueurs = evenements
    .filter((e) => e.t <= tMax && OBJECTIFS[e.type] && (e.side === "blue" || e.side === "red"))
    .map((e) => {
      const cote = e.side as Side;
      const { nom, objectif } = OBJECTIFS[e.type];
      return { cle: `${e.type}-${e.t}-${e.side}`, t: e.t, cote, nom, objectif };
    });
  const survole = marqueurs.find((m) => m.cle === actif);
  return (
    <g>
      {marqueurs.map(({ cle, t, cote, nom, objectif }) => (
        <g
          key={cle}
          role="img"
          tabIndex={0}
          aria-label={`${nom} ${COTE_LABEL[cote]} à ${horloge(t)}`}
          aria-describedby={cle === actif ? idInfobulle : undefined}
          onMouseEnter={() => activer(cle)}
          onMouseLeave={() => activer((a) => (a === cle ? null : a))}
          onFocus={() => activer(cle)}
          onBlur={() => activer((a) => (a === cle ? null : a))}
          className="outline-none [&:focus-visible>circle]:stroke-[3]"
        >
          <line x1={x(t)} x2={x(t)} y1={cadre.haut - 12} y2={cadre.hauteur - cadre.bas} className="stroke-trait" />
          <circle cx={x(t)} cy={cadre.haut - 20} r={10} className={cn("fill-plan2", TRAIT[cote])} />
          <g aria-hidden>
            <IconeObjectifSvg objectif={objectif} equipe={cote === "blue" ? 100 : 200} cx={x(t)} cy={cadre.haut - 20} taille={20} />
          </g>
        </g>
      ))}
      {survole && (
        <Infobulle
          id={idInfobulle}
          texte={`${survole.nom} · équipe ${COTE_EQUIPE[survole.cote]} · ${horloge(survole.t)}`}
          cx={x(survole.t)}
          cy={cadre.haut - 20}
          largeurGraphe={cadre.largeur}
        />
      )}
    </g>
  );
}

/** Les repères de temps du bas d'un graphe : le début, le milieu et la fin, en minutes. */
function RepresDeTemps({
  tMax,
  cadre,
  x,
  taille,
}: {
  tMax: number;
  cadre: Cadre;
  x: (t: number) => number;
  taille: string;
}) {
  const minutes = (t: number) => String(Math.round(t / 60));
  return (
    <g className={cn("fill-doux", taille)}>
      <text x={x(0)} y={cadre.hauteur - 4}>
        0
      </text>
      <text x={x(tMax / 2)} y={cadre.hauteur - 4} textAnchor="middle">
        {minutes(tMax / 2)}
      </text>
      <text x={x(tMax)} y={cadre.hauteur - 4} textAnchor="end">
        {minutes(tMax)} min
      </text>
    </g>
  );
}

function SansDonnees() {
  return (
    <p className="rounded-md border border-dashed py-10 text-center text-sm text-doux">
      Pas assez de données pour tracer cette courbe.
    </p>
  );
}

/** Les joueurs d'une équipe de la game. */
const idsDe = (players: Participant[]) => players.map((p) => p.playerId);

const SERIES_PETITES: Metrique["id"][] = ["kills", "cs", "niveau"];
const TITRES_PETITES: Record<string, string> = { kills: "Kills", cs: "CS", niveau: "Niveau moyen" };

/** Un petit graphe minimaliste : une courbe par équipe, la valeur finale de chacune en grand. */
function PetitGraphe({ game, chronologie, id, tMax }: { game: Recap; chronologie: Chronologie; id: Metrique["id"]; tMax: number }) {
  const m = metrique(id);
  const titre = TITRES_PETITES[id];
  const nature = natureDe(chronologie, m.serie);
  const traces: Trace[] = sidesOf(game).map((c) => ({
    cote: c.side,
    points: courbeDeGroupe(chronologie, idsDe(c.players), m),
  }));
  const max = Math.max(1, ...traces.flatMap((t) => t.points.map((p) => p.v)));
  const { x, y } = repere(PETIT, tMax, 0, max);
  const indisponible = nature === "indisponible";
  return (
    <Card role="group" aria-label={titre} className={cn("gap-2 py-4", indisponible && "opacity-50")}>
      <CardContent className="flex flex-col gap-2 px-4">
        <div className="flex items-center justify-between">
          <h3 className="titre text-2xl">{titre}</h3>
          <PastilleDeNature nature={nature} />
        </div>
        <div className="flex flex-wrap gap-x-4 titre text-3xl">
          {traces.map((t) => (
            <span key={t.cote} className={TEXTE[t.cote]}>
              {t.points.length > 0 ? nombreLabel(t.points[t.points.length - 1].v, m.moyenne ? 1 : 0) : "–"}
            </span>
          ))}
        </div>
        {indisponible || traces.every((t) => t.points.length === 0) ? (
          <p className="py-4 text-xs text-doux">Pas de courbe</p>
        ) : (
          <svg viewBox={`0 0 ${PETIT.largeur} ${PETIT.hauteur}`} className="block w-full" role="img" aria-label={`${titre} au fil de la game`}>
            <Grille cadre={PETIT} y={y} valeurs={[0, max / 2]} />
            {traces.map((t, i) => (
              <Courbe key={t.cote} trace={t} x={x} y={y} base={y(0)} aire={i === 0} epaisseur={2} rayon={3.5} />
            ))}
            <RepresDeTemps tMax={tMax} cadre={PETIT} x={x} taille="text-[9px]" />
          </svg>
        )}
      </CardContent>
    </Card>
  );
}

/** La métrique affichée au départ : la première dont la série n'est pas indisponible. */
const metriqueParDefaut = (chronologie: Chronologie): Metrique =>
  METRIQUES.find((m) => natureDe(chronologie, m.serie) !== "indisponible") ?? METRIQUES[0];

/** Le grand graphe : l'avantage de l'équipe bleue sur la rouge, ou la courbe d'un joueur. */
function GrandGraphe({ game, chronologie, tMax }: { game: Recap; chronologie: Chronologie; tMax: number }) {
  const [choix, choisir] = useState<Metrique["id"] | null>(null);
  const [joueurId, choisirJoueur] = useState<number | null>(null);
  const [vise, viser] = useState<number | null>(null);
  const [largeur, mesurer] = useLargeur();
  const idDecoupe = useId();
  const cadre = { ...GRAND, largeur };
  const m = choix ? metrique(choix) : metriqueParDefaut(chronologie);
  const cotes = sidesOf(game);
  const joueurs = cotes.flatMap((c) => c.players.map((p) => ({ p, side: c.side })));
  const joueur = joueurs.find((j) => j.p.playerId === joueurId);

  const [bleu, rouge] = cotes.map((c) => courbeDeGroupe(chronologie, idsDe(c.players), m));
  const points = joueur ? courbeDeGroupe(chronologie, [joueur.p.playerId], m) : ecart(bleu, rouge);
  const titre = joueur ? m.deJoueur(joueur.p.prenom) : m.avantage;

  const finale = points[points.length - 1];
  const decimales = m.moyenne ? 1 : 0;
  const finaleLabel = finale ? (joueur ? nombreLabel(finale.v, decimales) : signeLabel(finale.v, decimales)) : null;
  const nom = joueur
    ? `${titre} : ${finaleLabel} à ${horloge(finale?.t ?? 0)}`
    : `${titre} de l'équipe bleue sur la rouge : ${finaleLabel} à ${horloge(finale?.t ?? 0)}`;

  const extremum = Math.max(1, ...points.map((p) => Math.abs(p.v)));
  const bas = joueur ? 0 : -extremum;
  const { x, y } = repere(cadre, tMax, bas, extremum);
  const ligneZero = joueur ? undefined : 0;

  // Au survol, au doigt ou aux flèches, on lit la valeur du moment ; sinon celle de la fin.
  const lu = points[Math.min(vise ?? points.length - 1, points.length - 1)];
  const devant: Side | null = joueur ? joueur.side : !lu || lu.v === 0 ? null : lu.v > 0 ? "blue" : "red";
  const quand = !lu ? "" : vise === null ? "à la fin" : `à ${horloge(lu.t)}`;
  const viserA = (e: React.PointerEvent<HTMLDivElement>) => {
    const { left } = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - left - cadre.gauche) / (cadre.largeur - cadre.gauche - cadre.droite)) * tMax;
    viser(points.reduce((proche, p, i) => (Math.abs(p.t - t) < Math.abs(points[proche]!.t - t) ? i : proche), 0));
  };
  const fleches = (e: React.KeyboardEvent) => {
    const pas = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!pas) return;
    e.preventDefault();
    viser((i) => Math.max(0, Math.min(points.length - 1, (i ?? points.length - 1) + pas)));
  };

  return (
    <Card className="gap-3 py-5">
      <CardContent className="flex flex-col gap-4 px-5">
        <div>
          <h2 className="titre text-3xl">{titre}</h2>
          {lu && (
            <div aria-live="polite">
              <p className={cn("titre mt-2 text-6xl", devant && TEXTE[devant])}>{joueur ? nombreLabel(lu.v, decimales) : signeLabel(Math.abs(lu.v), decimales)}</p>
              <p className="text-zinc-300">
                {!joueur && (devant ? `pour l'équipe ${COTE_EQUIPE[devant]}, ` : "Égalité, ")}
                {quand}
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {METRIQUES.map((mt) => {
            const nature = natureDe(chronologie, mt.serie);
            const indisponible = nature === "indisponible";
            return (
              <button
                key={mt.id}
                type="button"
                disabled={indisponible}
                aria-pressed={mt.id === m.id}
                aria-label={`${mt.nom}, ${NATURE_LABEL[nature]}`}
                onClick={() => choisir(mt.id)}
                className={cn(
                  "seg flex items-center gap-1.5",
                  indisponible && "cursor-not-allowed opacity-40",
                )}
              >
                {mt.nom}
                <PastilleDeNature nature={nature} />
              </button>
            );
          })}
        </div>

        {points.length === 0 ? (
          <SansDonnees />
        ) : (
          <div
            ref={mesurer}
            tabIndex={0}
            role="group"
            aria-label="Graphique : flèches gauche et droite pour lire minute par minute"
            className="touch-pan-y rounded-lg select-none"
            onPointerMove={viserA}
            onPointerDown={viserA}
            onPointerLeave={() => viser(null)}
            onBlur={() => viser(null)}
            onKeyDown={fleches}
          >
          <svg viewBox={`0 0 ${cadre.largeur} ${cadre.hauteur}`} className="block w-full">
            <Grille
              cadre={cadre}
              y={y}
              valeurs={joueur ? [0, extremum / 2, extremum] : [-extremum, 0, extremum]}
              etiquettes={(v) => (joueur ? nombreLabel(v, decimales) : signeLabel(v, decimales))}
              zero={ligneZero}
            />
            <g role="img" aria-label={nom}>
              {joueur ? (
                <Courbe trace={{ cote: joueur.side, points }} x={x} y={y} base={y(0)} aire epaisseur={3} rayon={5} />
              ) : (
                // Bleue au-dessus de l'égalité, rouge en dessous : la même courbe, découpée à la ligne du zéro.
                (["blue", "red"] as const).map((c) => (
                  <g key={c} clipPath={`url(#${idDecoupe}${c})`}>
                    <clipPath id={`${idDecoupe}${c}`}>
                      <rect x={0} width={cadre.largeur} y={c === "blue" ? 0 : y(0)} height={c === "blue" ? y(0) : cadre.hauteur - y(0)} />
                    </clipPath>
                    <Courbe trace={{ cote: c, points }} x={x} y={y} base={y(0)} aire epaisseur={3} rayon={5} sansPoint={c !== (devant ?? "blue") || vise !== null} />
                  </g>
                ))
              )}
            </g>
            {vise !== null && lu && (
              <g className="pointer-events-none">
                <line x1={x(lu.t)} x2={x(lu.t)} y1={cadre.haut} y2={cadre.hauteur - cadre.bas} strokeOpacity={0.6} className="stroke-white" />
                <circle cx={x(lu.t)} cy={y(lu.v)} r={6} strokeWidth={3} className={cn("stroke-plan", devant ? POINT[devant] : "fill-white")} />
              </g>
            )}
            <Marqueurs evenements={chronologie.evenements} tMax={tMax} cadre={cadre} x={x} />
            <RepresDeTemps tMax={tMax} cadre={cadre} x={x} taille="text-[13px]" />
          </svg>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="mr-1 text-doux">Un joueur :</span>
          {joueurs.map(({ p, side }) => (
            <button
              key={p.playerId}
              type="button"
              aria-pressed={p.playerId === joueurId}
              onClick={() => choisirJoueur(p.playerId === joueurId ? null : p.playerId)}
              className={cn(
                "flex min-h-9 items-center gap-1.5 rounded-lg border-b-3 bg-plan2 pr-2.5 pl-1",
                sideBorderClass(side),
                p.playerId === joueurId ? "bg-white text-black" : "text-white hover:brightness-125",
              )}
            >
              <span aria-hidden className="flex">
                <IconeChampion championId={p.championId} className="size-5 rounded-full" />
              </span>
              {p.prenom}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** L'onglet Courbes : l'avantage entre équipes au fil de la game, puis trois petits graphes (kills, CS, niveau). */
export function OngletCourbes({ game }: { game: Recap }) {
  const chronologie = game.chronologie;
  if (!chronologie || chronologie.points.length === 0) {
    return (
      <Alert>
        <AlertDescription>
          <strong>Cette game n'a pas de chronologie.</strong> Les courbes viennent d'un Rapport envoyé par un Companion à
          jour pendant la partie ; les games enregistrées sans, ou saisies à la main, n'en ont pas.
        </AlertDescription>
      </Alert>
    );
  }
  const tMax = Math.max(...chronologie.points.map((p) => p.t));
  return (
    <div className="flex flex-col gap-4">
      <GrandGraphe game={game} chronologie={chronologie} tMax={tMax} />
      <div className="grid gap-4 sm:grid-cols-3">
        {SERIES_PETITES.map((id) => (
          <PetitGraphe key={id} game={game} chronologie={chronologie} id={id} tMax={tMax} />
        ))}
      </div>
    </div>
  );
}

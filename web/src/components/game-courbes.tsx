import { useCallback, useId, useState } from "react";
import type { Schemas } from "@/api/client";
import { Compteur } from "@/components/affrontement";
import type { Participant, Side } from "@/components/game-equipe-table";
import { sidesOf } from "@/components/game-scoreboard";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { IconeObjectifSvg, type Objectif } from "@/components/icones-de-jeu/icone-objectif";
import { ICONES_DE_MESURE } from "@/components/icones-de-jeu/icones-de-mesure";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import {
  type Chronologie,
  courbeDeGroupe,
  ecart,
  hauteurSurLeTrace,
  horloge,
  type Metrique,
  METRIQUES,
  metrique,
  type Nature,
  NATURE_LABEL,
  natureDe,
  plafondRond,
  ranger,
  signeLabel,
  traceLisse,
} from "@/lib/courbes";
import { nombreLabel } from "@/lib/game";
import { sideBorderClass } from "@/lib/tier-styles";
import { useGlisse } from "@/lib/use-glisse";
import { cn } from "@/lib/utils";

type Recap = Schemas["GameRecapResponse"];

const TRAIT: Record<Side, string> = { blue: "stroke-bleu", red: "stroke-rouge" };
const AIRE: Record<Side, string> = { blue: "fill-bleu/20", red: "fill-rouge/20" };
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

interface Cadre {
  largeur: number;
  hauteur: number;
  gauche: number;
  droite: number;
  haut: number;
  bas: number;
}

/** La hauteur du tracé seul, sans les rangées d'objectifs autour. */
const HAUTEUR_DU_TRACE = 260;
const LARGEUR_DE_DEPART = 800;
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

/** Les traits discrets d'un petit graphe : l'axe du bas et une ligne intermédiaire. */
function Grille({ cadre, y, valeurs }: { cadre: Cadre; y: (v: number) => number; valeurs: number[] }) {
  return valeurs.map((v) => <line key={v} x1={cadre.gauche} x2={cadre.largeur - cadre.droite} y1={y(v)} y2={y(v)} className="stroke-trait" />);
}

/** Une courbe lissée, son aire jusqu'à la ligne de base, et si on le veut un point sur sa dernière valeur. */
function Courbe({ xy, cote, base, aire = false, epaisseur, rayon }: { xy: [number, number][]; cote: Side; base: number; aire?: boolean; epaisseur: number; rayon?: number }) {
  const dernier = xy[xy.length - 1];
  if (!dernier) return null;
  const ligne = traceLisse(xy);
  return (
    <g>
      {aire && xy.length > 1 && <path d={`${ligne} L${dernier[0]} ${base} L${xy[0]![0]} ${base} Z`} className={AIRE[cote]} />}
      {xy.length > 1 && (
        <path d={ligne} fill="none" strokeWidth={epaisseur} strokeLinecap="round" strokeLinejoin="round" className={TRAIT[cote]} />
      )}
      {rayon && <circle cx={dernier[0]} cy={dernier[1]} r={rayon} className={POINT[cote]} />}
    </g>
  );
}

/** La largeur réelle d'une boîte : le graphe se redessine à sa taille, ses textes restent lisibles sur téléphone. */
function useLargeur() {
  const [largeur, setLargeur] = useState(LARGEUR_DE_DEPART);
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

/** L'infobulle d'un marqueur, dessinée par-dessus le graphe et gardée dans ses bords. */
function Infobulle({ id, texte, cx, haut, largeurGraphe }: { id: string; texte: string; cx: number; haut: number; largeurGraphe: number }) {
  const largeur = texte.length * 7.2 + 16;
  const gauche = Math.min(Math.max(cx - largeur / 2, 2), largeurGraphe - largeur - 2);
  return (
    <g id={id} role="tooltip" className="pointer-events-none">
      <rect x={gauche} y={haut} width={largeur} height={24} rx={4} className="fill-white" />
      <text x={gauche + largeur / 2} y={haut + 17} textAnchor="middle" className="fill-black text-[13px] font-medium">
        {texte}
      </text>
    </g>
  );
}

interface Marqueur {
  cle: string;
  t: number;
  cote: Side;
  nom: string;
  objectif: Objectif;
}

/** La place d'un marqueur : plus petit sur téléphone, où une game entière tient en 260 px. */
const tailleDeMarqueur = (largeur: number) => (largeur < 500 ? 19 : 24);

/** Les objectifs pris par un camp, triés par heure. */
const objectifsDe = (evenements: Chronologie["evenements"], cote: Side, tMax: number): Marqueur[] =>
  evenements
    .filter((e) => e.side === cote && e.t <= tMax && OBJECTIFS[e.type])
    .sort((a, b) => a.t - b.t)
    .map((e, i) => ({ cle: `${e.type}-${e.t}-${cote}-${i}`, t: e.t, cote, ...OBJECTIFS[e.type]! }));

/** Les objectifs : ceux des bleus au-dessus du tracé, ceux des rouges en dessous. Chacun se pose quand la courbe l'atteint. */
function Marqueurs({
  marqueurs,
  rangees,
  tDessine,
  tVise,
  cadre,
  x,
}: {
  marqueurs: Record<Side, Marqueur[]>;
  rangees: Record<Side, number[]>;
  /** L'instant atteint par le tracé qui se dessine. */
  tDessine: number;
  /** L'instant lu : les objectifs de la même minute ressortent. */
  tVise: number | null;
  cadre: Cadre;
  x: (t: number) => number;
}) {
  const idInfobulle = useId();
  const taille = tailleDeMarqueur(cadre.largeur);
  const [actif, activer] = useState<string | null>(null);
  const bord = { blue: cadre.haut, red: cadre.hauteur - cadre.bas };
  const places = (["blue", "red"] as const).flatMap((cote) =>
    marqueurs[cote].map((m, i) => {
      const ecartAuBord = (rangees[cote][i]! + 0.5) * taille + 4;
      return { ...m, cx: x(m.t), cy: cote === "blue" ? bord.blue - ecartAuBord : bord.red + ecartAuBord };
    }),
  );
  const survole = places.find((m) => m.cle === actif);
  return (
    <g>
      {survole && <line x1={survole.cx} x2={survole.cx} y1={bord.blue} y2={bord.red} className={cn("pointer-events-none", TRAIT[survole.cote])} />}
      {places.map(({ cle, t, cote, nom, objectif, cx, cy }) => (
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
          className={cn(
            "outline-none transition-opacity [&:focus-visible_circle]:stroke-[3]",
            t > tDessine ? "opacity-0" : tVise !== null && Math.abs(t - tVise) > 45 && cle !== actif && "opacity-30",
          )}
        >
          <g className={cn("origin-center [transform-box:fill-box]", t <= tDessine && "tampon")}>
            <circle cx={cx} cy={cy} r={taille / 2 - 1} className={cn("fill-fond", TRAIT[cote])} />
            <g aria-hidden>
              <IconeObjectifSvg objectif={objectif} equipe={cote === "blue" ? 100 : 200} cx={cx} cy={cy} taille={taille - 4} />
            </g>
          </g>
        </g>
      ))}
      {survole && (
        <Infobulle
          id={idInfobulle}
          texte={`${survole.nom} · équipe ${COTE_EQUIPE[survole.cote]} · ${horloge(survole.t)}`}
          cx={survole.cx}
          haut={survole.cote === "blue" ? survole.cy + 16 : survole.cy - 40}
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
  const Icone = ICONES_DE_MESURE[id];
  const traces = sidesOf(game).map((c) => ({ cote: c.side, points: courbeDeGroupe(chronologie, idsDe(c.players), m) }));
  const max = Math.max(1, ...traces.flatMap((t) => t.points.map((p) => p.v)));
  const { x, y } = repere(PETIT, tMax, 0, max);
  const indisponible = nature === "indisponible";
  return (
    <Card role="group" aria-label={titre} className={cn("gap-2 py-4", indisponible && "opacity-50")}>
      <CardContent className="flex flex-col gap-2 px-4">
        <div className="flex items-center justify-between">
          <h3 className="titre flex items-center gap-2 text-2xl">
            <Icone aria-hidden className="size-4.5 text-doux" />
            {titre}
          </h3>
          <PastilleDeNature nature={nature} />
        </div>
        <div className="flex flex-wrap gap-x-4 titre text-3xl">
          {traces.map((t) => (
            <span key={t.cote} className={TEXTE[t.cote]}>
              {t.points.length > 0 ? <Compteur valeur={t.points[t.points.length - 1]!.v} format={(v) => nombreLabel(v, m.moyenne ? 1 : 0)} /> : "–"}
            </span>
          ))}
        </div>
        {indisponible || traces.every((t) => t.points.length === 0) ? (
          <p className="py-4 text-xs text-doux">Pas de courbe</p>
        ) : (
          <svg viewBox={`0 0 ${PETIT.largeur} ${PETIT.hauteur}`} className="devoile block w-full" role="img" aria-label={`${titre} au fil de la game`}>
            <Grille cadre={PETIT} y={y} valeurs={[0, max / 2]} />
            {traces.map((t, i) => (
              <Courbe key={t.cote} cote={t.cote} xy={t.points.map((p) => [x(p.t), y(p.v)])} base={y(0)} aire={i === 0} epaisseur={2} rayon={3.5} />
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
  const m = choix ? metrique(choix) : metriqueParDefaut(chronologie);
  const Icone = ICONES_DE_MESURE[m.id];
  const cotes = sidesOf(game);
  const joueurs = cotes.flatMap((c) => c.players.map((p) => ({ p, side: c.side })));
  const joueur = joueurs.find((j) => j.p.playerId === joueurId);

  const [bleu, rouge] = cotes.map((c) => courbeDeGroupe(chronologie, idsDe(c.players), m));
  const points = joueur ? courbeDeGroupe(chronologie, [joueur.p.playerId], m) : ecart(bleu!, rouge!);
  const titre = joueur ? m.deJoueur(joueur.p.prenom) : m.avantage;

  const finale = points[points.length - 1];
  const decimales = m.moyenne ? 1 : 0;
  const finaleLabel = finale ? (joueur ? nombreLabel(finale.v, decimales) : signeLabel(finale.v, decimales)) : null;
  const nom = joueur
    ? `${titre} : ${finaleLabel} à ${horloge(finale?.t ?? 0)}`
    : `${titre} de l'équipe bleue sur la rouge : ${finaleLabel} à ${horloge(finale?.t ?? 0)}`;

  const marqueurs = { blue: objectifsDe(chronologie.evenements, "blue", tMax), red: objectifsDe(chronologie.evenements, "red", tMax) };
  const { x } = repere({ largeur, hauteur: 0, gauche: 54, droite: 14, haut: 0, bas: 0 }, tMax, 0, 1);
  const taille = tailleDeMarqueur(largeur);
  const rangees = {
    blue: ranger(marqueurs.blue.map((e) => x(e.t)), taille),
    red: ranger(marqueurs.red.map((e) => x(e.t)), taille),
  };
  const place = (r: number[]) => (r.length === 0 ? 0 : (Math.max(...r) + 1) * taille + 8);
  const haut = 10 + place(rangees.blue);
  const bas = 24 + place(rangees.red);
  const cadre: Cadre = { largeur, hauteur: haut + HAUTEUR_DU_TRACE + bas, gauche: 54, droite: 14, haut, bas };

  const plafond = plafondRond(Math.max(1, ...points.map((p) => Math.abs(p.v))));
  const { y } = repere(cadre, tMax, joueur ? 0 : -plafond, plafond);
  // D'une mesure à l'autre, la courbe et sa ligne de base glissent jusqu'à leur nouvelle place.
  const [base, ...hauteurs] = useGlisse([y(0), ...points.map((p) => y(p.v))]) as [number, ...number[]];
  const xy = points.map((p, i): [number, number] => [x(p.t), hauteurs[i]!]);

  // À l'entrée, le tracé avance dans la game et le grand chiffre le suit.
  const [avance] = useGlisse([1], { duree: 1800, depuis: 0 });
  const tDessine = avance! * tMax;
  const iDessine = Math.max(0, points.findLastIndex((p) => p.t <= tDessine));

  // Au survol, au doigt ou aux flèches, on lit la valeur du moment ; sinon celle de la fin.
  const iLu = Math.min(vise ?? iDessine, points.length - 1);
  const lu = points[iLu];
  const devant: Side | null = joueur ? joueur.side : !lu || lu.v === 0 ? null : lu.v > 0 ? "blue" : "red";
  const quand = !lu ? "" : vise === null && lu === finale ? "à la fin" : `à ${horloge(lu.t)}`;
  const tete: [number, number] | null = !lu ? null : vise !== null || avance === 1 ? xy[iLu]! : [x(tDessine), hauteurSurLeTrace(xy, x(tDessine))];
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
  const etiquette = (v: number) => (joueur ? nombreLabel : signeLabel)(v, Number.isInteger(v) ? 0 : 1);

  return (
    <Card className="gap-3 py-5">
      <CardContent className="flex flex-col gap-4 px-4 sm:px-5">
        <div>
          <h2 className="titre flex items-center gap-2.5 text-3xl">
            <Icone aria-hidden className="size-6 text-doux" />
            {titre}
          </h2>
          {lu && (
            // Annoncé seulement quand on lit la courbe : pas pendant qu'elle se dessine.
            <div aria-live={vise === null ? "off" : "polite"}>
              <p className={cn("titre mt-2 text-7xl transition-colors", devant && TEXTE[devant])}>{joueur ? nombreLabel(lu.v, decimales) : signeLabel(Math.abs(lu.v), decimales)}</p>
              <p className="text-zinc-300">
                {!joueur && (devant ? `pour l'équipe ${COTE_EQUIPE[devant]}, ` : "Égalité, ")}
                {quand}
              </p>
            </div>
          )}
        </div>
        <div className="-mx-4 flex items-center gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          {METRIQUES.map((mt) => {
            const nature = natureDe(chronologie, mt.serie);
            const indisponible = nature === "indisponible";
            const IconeDeMetrique = ICONES_DE_MESURE[mt.id];
            return (
              <button
                key={mt.id}
                type="button"
                disabled={indisponible}
                aria-pressed={mt.id === m.id}
                aria-label={`${mt.nom}, ${NATURE_LABEL[nature]}`}
                onClick={() => choisir(mt.id)}
                className={cn("seg flex shrink-0 items-center gap-1.5", indisponible && "cursor-not-allowed opacity-40")}
              >
                <IconeDeMetrique aria-hidden className="size-4.5" />
                {mt.nom}
                {nature !== "reelle" && <PastilleDeNature nature={nature} />}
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
            className="cursor-crosshair touch-pan-y rounded-lg select-none"
            onPointerMove={viserA}
            onPointerDown={viserA}
            onPointerLeave={() => viser(null)}
            onBlur={() => viser(null)}
            onKeyDown={fleches}
          >
            <svg viewBox={`0 0 ${cadre.largeur} ${cadre.hauteur}`} className="block w-full">
              <clipPath id={`${idDecoupe}entree`}>
                <rect width={avance === 1 ? cadre.largeur : x(tDessine)} height={cadre.hauteur} />
              </clipPath>
              <g key={`${m.id}${joueurId}`} className="croise">
                {(joueur ? [plafond, plafond / 2, 0] : [plafond, 0, -plafond]).map((v) => (
                  <g key={v}>
                    {v !== 0 && <line x1={cadre.gauche} x2={largeur - cadre.droite} y1={y(v)} y2={y(v)} className="stroke-trait" />}
                    <text x={cadre.gauche - 8} y={y(v) + 4} textAnchor="end" className="fill-doux text-[13px]">
                      {etiquette(v)}
                    </text>
                  </g>
                ))}
                {!joueur && (
                  <g className="fill-doux text-[13px]">
                    <text x={cadre.gauche + 8} y={cadre.haut + 20}>Bleus devant</text>
                    <text x={cadre.gauche + 8} y={cadre.hauteur - cadre.bas - 12}>Rouges devant</text>
                  </g>
                )}
              </g>
              <g role="img" aria-label={nom} clipPath={`url(#${idDecoupe}entree)`}>
                {joueur ? (
                  <Courbe cote={joueur.side} xy={xy} base={base} aire epaisseur={3} />
                ) : (
                  // Bleue au-dessus de l'égalité, rouge en dessous : la même courbe, découpée à la ligne du zéro.
                  (["blue", "red"] as const).map((c) => (
                    <g key={c} clipPath={`url(#${idDecoupe}${c})`}>
                      <clipPath id={`${idDecoupe}${c}`}>
                        <rect width={cadre.largeur} y={c === "blue" ? 0 : base} height={c === "blue" ? base : cadre.hauteur - base} />
                      </clipPath>
                      <Courbe cote={c} xy={xy} base={base} aire epaisseur={3} />
                    </g>
                  ))
                )}
              </g>
              <line x1={cadre.gauche} x2={largeur - cadre.droite} y1={base} y2={base} className="stroke-doux" />
              {tete && (
                <g className="pointer-events-none">
                  {(vise !== null || avance! < 1) && (
                    <line x1={tete[0]} x2={tete[0]} y1={cadre.haut} y2={cadre.hauteur - cadre.bas} strokeOpacity={0.6} className="stroke-white" />
                  )}
                  <circle cx={tete[0]} cy={tete[1]} r={7} strokeWidth={3} className={cn("stroke-plan", devant ? POINT[devant] : "fill-white")} />
                </g>
              )}
              <RepresDeTemps tMax={tMax} cadre={cadre} x={x} taille="text-[13px]" />
              <Marqueurs marqueurs={marqueurs} rangees={rangees} tDessine={tDessine} tVise={vise === null ? null : (lu?.t ?? null)} cadre={cadre} x={x} />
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
                "flex min-h-11 items-center gap-2 rounded-lg border-b-3 bg-plan2 pr-3 pl-1.5 transition-colors",
                sideBorderClass(side),
                p.playerId === joueurId ? "bg-white text-black" : "text-white hover:brightness-125",
              )}
            >
              <span aria-hidden className="flex">
                <IconeChampion championId={p.championId} className="size-7 rounded-full" />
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

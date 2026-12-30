import { ChevronDownIcon, UsersIcon } from "lucide-react";
import { type PointerEvent, useId, useMemo, useState } from "react";
import { AvatarJoueur } from "@/components/avatar-joueur";
import { CARTE_URL } from "@/components/replay/carte-replay";
import "@/components/replay/replay.css";
import { Seg } from "@/components/seg";
import { chaleurDe, type Filtres, killProche, opaciteDesTaches, PART_A_MI_RAYON, type Periode, PERIODES, type PointDeChaleur, type Quoi, RAYON_DE_TACHE, zonesChaudes } from "@/lib/heatmap";
import { carreUrl } from "@/lib/images-de-champion";
import { heure } from "@/lib/lecteur-de-replay";
import { COTE_CARTE, type Cote, type EvenementDeReplay, type JoueurDeReplay, phraseDe, type Replay } from "@/lib/replay";
import { useLargeur } from "@/lib/use-largeur";
import { cn } from "@/lib/utils";

const QUOI = [["morts", "Morts"], ["kills", "Kills"], ["presence", "Présence"]] as const satisfies readonly (readonly [Quoi, string])[];
const COTES = [["blue", "Bleus"], ["red", "Rouges"], ["tous", "Les deux"]] as const satisfies readonly (readonly [Cote | "tous", string])[];
const CAMP = { blue: "les bleus", red: "les rouges", tous: "les joueurs" };
/** Au singulier pour un joueur, au pluriel pour une équipe. */
const VERBES: Record<Quoi, [string, string]> = { morts: ["meurt", "meurent"], kills: ["tue", "tuent"], presence: ["est", "sont"] };
const NOMS: Record<Quoi, string> = { morts: "mort", kills: "kill", presence: "position" };

/** Une couleur de chaleur par palier, de froid à chaud. */
interface Palette { rouge: string; vert: string; bleu: string; degrade: string }
/** Vert, jaune, puis un rouge plus sombre que les points rouges, pour qu'ils y restent visibles. */
const RADAR: Palette = {
  rouge: "0.04 0.07 0.49 0.96 0.94 0.69",
  vert: "0.36 0.6 0.8 0.83 0.44 0.06",
  bleu: "0.21 0.29 0.18 0.14 0.11 0.1",
  degrade: "bg-[linear-gradient(90deg,#0a5c36,#129a4a,#7ccb2f,#f5d423,#f0701c,#b0101a)]",
};
/** La couleur d'un joueur comparé : sa chaleur va du sombre au vif, `repere` colore ses points et ses barres. */
interface Teinte extends Palette { repere: string; forme: Cote }
/** Les couleurs des équipes, et celle du second joueur quand les deux sont de la même. */
const TEINTES: Record<Cote | "coequipier", Omit<Teinte, "forme">> = {
  blue: {
    rouge: "0.05 0.08 0.12 0.23 0.3 0.44",
    vert: "0.16 0.27 0.39 0.51 0.6 0.69",
    bleu: "0.4 0.64 0.84 0.96 1 1",
    degrade: "bg-[linear-gradient(90deg,#0c2a66,#1444a3,#1f63d6,#3a83f5,#4c9aff,#6fb0ff)]",
    repere: "var(--color-bleu)",
  },
  red: {
    rouge: "0.37 0.58 0.79 0.93 1 1",
    vert: "0.06 0.1 0.17 0.26 0.35 0.48",
    bleu: "0.07 0.1 0.15 0.22 0.31 0.43",
    degrade: "bg-[linear-gradient(90deg,#5e0f12,#931a1a,#c92c26,#ee4339,#ff5a4f,#ff7a6e)]",
    repere: "var(--color-rouge)",
  },
  coequipier: {
    rouge: "0.03 0.05 0.12 0.3 0.45 0.55",
    vert: "0.34 0.52 0.68 0.8 0.89 0.95",
    bleu: "0.16 0.2 0.2 0.17 0.15 0.15",
    degrade: "bg-[linear-gradient(90deg,#085729,#0d8533,#1fad33,#4dcc2b,#73e326,#8cf226)]",
    repere: "#8cf226",
  },
};
/** Chacun la couleur et la forme de son équipe ; deux coéquipiers se confondraient, le second passe au vert. */
function teintesDe(joueurs: JoueurDeReplay[]): Teinte[] {
  return joueurs.map(({ side }, rang) => {
    const coequipier = rang > 0 && side === joueurs[0]!.side;
    const camp = side === "blue" ? "blue" : "red";
    return { ...TEINTES[coequipier ? "coequipier" : camp], forme: coequipier ? (camp === "blue" ? "red" : "blue") : camp };
  });
}
const OPACITE = "0 0.55 0.75 0.85 0.92 0.95";
const EN_ALPHA = "0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 1 0";

/** Un bleu tombé est un rond, un rouge un losange : la forme le dit aussi à qui distingue mal les couleurs. */
function Marque({ camp, grande = false, couleur }: { camp: Cote | null; grande?: boolean; couleur?: string }) {
  const style = cn(grande ? "stroke-white" : "stroke-black", !couleur && (camp === "blue" ? "fill-bleu" : camp === "red" ? "fill-rouge" : "fill-doux"));
  const r = grande ? 7 : 4;
  return camp === "red" ? (
    <path d={`M0 ${-r * 1.25} L${r * 1.25} 0 L0 ${r * 1.25} L${-r * 1.25} 0 Z`} strokeWidth={grande ? 2 : 1.5} fill={couleur} className={style} />
  ) : (
    <circle r={r} strokeWidth={grande ? 2 : 1.5} fill={couleur} className={style} />
  );
}

const BULLE = { largeur: 210, hauteur: 52, ecart: 14 };

/** Le récit du kill, au-dessus de lui, ou dessous s'il touche le haut de la carte ; jamais hors du cadre. */
function Bulle({ point: { x, y, zone, kill }, joueurs, echelle }: { point: PointDeChaleur; joueurs: JoueurDeReplay[]; echelle: number }) {
  const largeur = BULLE.largeur * echelle;
  const enBas = y < (BULLE.hauteur + BULLE.ecart) * echelle;
  // Près d'un bord, le cadre s'arrête à la carte et le texte se cale du côté du point.
  const max = COTE_CARTE - largeur - 4;
  const voulu = x - largeur / 2;
  const gauche = Math.max(4, Math.min(max, voulu));
  const haut = y + (enBas ? BULLE.ecart : -BULLE.ecart - BULLE.hauteur) * echelle;
  return (
    <foreignObject width={BULLE.largeur} height={BULLE.hauteur} transform={`translate(${gauche} ${haut}) scale(${echelle})`} className="pointer-events-none">
      <div className={cn("flex h-full", voulu < 4 ? "justify-start" : voulu > max ? "justify-end" : "justify-center", enBas ? "items-start" : "items-end")}>
        <div className="max-w-full rounded-md bg-black/90 px-2.5 py-1.5 text-center ring-1 ring-white/25">
          <p className="truncate text-sm leading-tight font-semibold text-white">{phraseDe(kill!, joueurs)}</p>
          <p className="text-xs leading-tight text-zinc-300">{heure(kill!.t)}, {zone}</p>
        </div>
      </div>
    </foreignObject>
  );
}

/** Chaque point pose une tache ; là où elles s'additionnent, le filtre monte dans la palette. Une zone choisie éteint les autres. */
function CarteDeChaleur({ couches, teintes, titre, zone, montre, joueurs, onMontrer }: {
  /** Une seule, ou une par joueur comparé. */
  couches: PointDeChaleur[][];
  /** Une par couche, en comparaison. */
  teintes?: Teinte[];
  titre: string;
  zone: string | null;
  montre: PointDeChaleur | null;
  joueurs: JoueurDeReplay[];
  onMontrer: (kill: EvenementDeReplay | null) => void;
}) {
  const id = useId();
  // La carte rétrécit sur un téléphone : points et textes grossissent d'autant.
  const echelle = useLargeur() < 640 ? 1.4 : 0.9;
  // La même tache pour tous les joueurs, sinon deux morts brilleraient autant que neuf.
  const opacite = useMemo(() => Math.min(1, ...couches.map(opaciteDesTaches)), [couches]);
  const marque = (p: PointDeChaleur, rang: number, grande = false) => <Marque camp={teintes ? teintes[rang]!.forme : p.camp} couleur={teintes?.[rang]!.repere} grande={grande} />;
  const allume = (p: PointDeChaleur) => zone === null || p.zone === zone;
  const viser = (e: PointerEvent<SVGSVGElement>) => {
    const cadre = e.currentTarget.getBoundingClientRect();
    const versLaCarte = COTE_CARTE / (cadre.width || COTE_CARTE);
    const lieu = { x: (e.clientX - cadre.left) * versLaCarte, y: (e.clientY - cadre.top) * versLaCarte };
    onMontrer(killProche(couches.flat().filter(allume), lieu, 24 * versLaCarte)?.kill ?? null);
  };
  return (
    <svg
      viewBox={`0 0 ${COTE_CARTE} ${COTE_CARTE}`}
      role="img"
      aria-label={`${titre}, sur la carte. Le détail est dans la liste des zones.`}
      onPointerDown={viser}
      onPointerMove={(e) => e.pointerType === "mouse" && viser(e)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onMontrer(null)}
      className={cn("scene block aspect-square w-full rounded-xl bg-black", montre && "cursor-pointer")}
    >
      <defs>
        <radialGradient id={`${id}tache`}>
          <stop offset="0" stopColor="#fff" stopOpacity={opacite} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={opacite * PART_A_MI_RAYON} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        {couches.map((_, rang) => {
          const palette = teintes?.[rang] ?? RADAR;
          return (
            <filter key={rang} id={`${id}chaleur${rang}`} x="0" y="0" width={COTE_CARTE} height={COTE_CARTE} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
              <feColorMatrix values={EN_ALPHA} />
              <feComponentTransfer>
                <feFuncR type="table" tableValues={palette.rouge} />
                <feFuncG type="table" tableValues={palette.vert} />
                <feFuncB type="table" tableValues={palette.bleu} />
                <feFuncA type="table" tableValues={OPACITE} />
              </feComponentTransfer>
            </filter>
          );
        })}
      </defs>
      <image href={CARTE_URL} width={COTE_CARTE} height={COTE_CARTE} className="fond-de-carte" />
      {/* Isolées de la carte, les couleurs des deux joueurs s'éclaircissent entre elles sans la délaver. */}
      <g className="isolate">
        {couches.map((points, rang) => (
          <g key={rang} filter={`url(#${id}chaleur${rang})`} className="mix-blend-screen">
            {points.filter(allume).map(({ x, y }, i) => <circle key={i} data-tache cx={x} cy={y} r={RAYON_DE_TACHE} fill={`url(#${id}tache)`} />)}
          </g>
        ))}
      </g>
      {couches.map((points, rang) => points.map((p, i) => p.kill && p !== montre && (
        <g key={`${rang}-${i}`} data-kill transform={`translate(${p.x} ${p.y}) scale(${echelle})`} className={cn(!allume(p) && "opacity-30")}>
          {marque(p, rang)}
        </g>
      )))}
      {montre && (
        <>
          <g data-kill transform={`translate(${montre.x} ${montre.y}) scale(${echelle})`}>{marque(montre, couches.findIndex((c) => c.includes(montre)), true)}</g>
          <Bulle point={montre} joueurs={joueurs} echelle={echelle} />
        </>
      )}
    </svg>
  );
}

function Legende({ quoi, points }: { quoi: Quoi; points: PointDeChaleur[] }) {
  const camps = (["blue", "red"] as const).filter((camp) => points.some((p) => p.camp === camp));
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-sm text-doux">
      <p className="flex items-center gap-2.5">
        Peu
        <span aria-hidden="true" className={cn("h-2 w-24 rounded-full", RADAR.degrade)} />
        Beaucoup
      </p>
      {quoi === "presence" ? (
        <p>Une position par minute, hors fontaine</p>
      ) : (
        <ul className="flex gap-4">
          {camps.map((camp) => (
            <li key={camp} className="flex items-center gap-1.5">
              <svg viewBox="-7 -7 14 14" aria-hidden="true" className="size-3.5"><Marque camp={camp} /></svg>
              {camp === "blue" ? "Bleu tué" : "Rouge tué"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Le visage du champion se repère plus vite que le prénom ; sur un téléphone, la rangée défile. */
function ChoixDuJoueur({ joueurs, valeur, onChange, compares, teintes }: {
  joueurs: JoueurDeReplay[];
  valeur: number | null;
  onChange: (joueur: number | null) => void;
  /** Les joueurs comparés, dans l'ordre de leurs couleurs ; null hors comparaison. */
  compares: number[] | null;
  teintes: Teinte[];
}) {
  const choisi = (joueur: number) => (compares ? compares.includes(joueur) : valeur === joueur);
  return (
    <div role="group" aria-label={compares ? "Joueurs à comparer" : "Joueur"} className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      {!compares && <button type="button" aria-pressed={valeur === null} onClick={() => onChange(null)} className="seg shrink-0">Tous</button>}
      {joueurs.map((j) => (
        <button key={j.joueur} type="button" aria-pressed={choisi(j.joueur)} onClick={() => onChange(valeur === j.joueur ? null : j.joueur)} className="seg flex shrink-0 items-center gap-2 pl-2">
          <span aria-hidden="true" className={cn("rounded-full ring-2", j.side === "blue" ? "ring-bleu" : "ring-rouge")}>
            <AvatarJoueur prenom={j.prenom} avatarUrl={j.championId && carreUrl(j.championId)} className="size-7 text-[11px]" />
          </span>
          {j.prenom}
          {compares?.includes(j.joueur) && <Repere teinte={teintes[compares.indexOf(j.joueur)]!} />}
        </button>
      ))}
    </div>
  );
}

function Repere({ teinte }: { teinte: Teinte }) {
  return <svg viewBox="-6 -6 12 12" aria-hidden="true" className="size-4 shrink-0"><Marque camp={teinte.forme} couleur={teinte.repere} /></svg>;
}

/** La barre d'une zone, aux couleurs des points de la carte : les bleus, puis les rouges. */
function PartDesCamps({ points, max }: { points: PointDeChaleur[]; max: number }) {
  const largeur = (nombre: number) => (nombre / max) * 100;
  const bleus = largeur(points.filter((p) => p.camp === "blue").length);
  const rouges = largeur(points.filter((p) => p.camp === "red").length);
  return (
    <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-trait">
      <rect data-camp="blue" width={bleus} height="8" className="fill-bleu" />
      <rect data-camp="red" x={bleus} width={rouges} height="8" className="fill-rouge" />
    </svg>
  );
}

/** Toutes les zones, à choisir pour les isoler sur la carte et lire leurs kills : la carte entière, en texte. */
function Zones({ points, joueurs, presence, zone, montre, onZone, onMontrer }: {
  points: PointDeChaleur[];
  joueurs: JoueurDeReplay[];
  presence: boolean;
  zone: string | null;
  montre: PointDeChaleur | null;
  onZone: (zone: string | null) => void;
  onMontrer: (kill: EvenementDeReplay | null) => void;
}) {
  const zones = zonesChaudes(points);
  return (
    <section className="min-w-0 rounded-xl bg-plan p-4.5">
      <h3 className="titre text-3xl">Zones les plus chaudes</h3>
      {zones.length === 0 ? (
        <p className="mt-3 text-doux">Rien avec ces filtres. Choisis un autre joueur ou un autre moment.</p>
      ) : (
        <ul className="-mx-2 mt-2 flex flex-col">
          {zones.map(({ zone: nom, nombre }) => {
            const ouverte = nom === zone;
            return (
              <li key={nom}>
                <button
                  type="button"
                  aria-pressed={ouverte}
                  onClick={() => onZone(ouverte ? null : nom)}
                  className={cn("grid min-h-11 w-full grid-cols-[6.5rem_minmax(0,1fr)_2.75rem_1rem] items-center gap-3 rounded-lg px-2 text-left hover:bg-plan2", ouverte && "bg-plan2 font-semibold")}
                >
                  <span>{nom}</span>
                  <PartDesCamps points={points.filter((p) => p.zone === nom)} max={zones[0]!.nombre} />
                  <span className="text-right tabular-nums">{presence ? `${Math.round((nombre / points.length) * 100)} %` : nombre}</span>
                  {!presence && <ChevronDownIcon aria-hidden="true" className={cn("size-4 text-doux transition-transform motion-reduce:transition-none", ouverte && "rotate-180")} />}
                </button>
                {ouverte && !presence && (
                  <ul className="py-1">
                    {points.map((p, i) => p.zone === nom && p.kill && (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => onMontrer(p.kill)}
                          onFocus={() => onMontrer(p.kill)}
                          onPointerEnter={() => onMontrer(p.kill)}
                          className={cn("flex min-h-10 w-full items-center gap-3 rounded-lg px-2 text-left text-[15px] text-zinc-300", p === montre && "bg-plan2 text-white")}
                        >
                          <span className="w-11 shrink-0 text-right text-doux tabular-nums">{heure(p.kill.t)}</span>
                          <span className="min-w-0 truncate">{phraseDe(p.kill, joueurs)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** La carte, puis ses zones à côté dès que la place le permet. */
const COLONNES = "grid items-start gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,max(30rem,100dvh-22rem))_minmax(20rem,1fr)]";

type Chaleur = ReturnType<typeof chaleurDe> & { joueur: JoueurDeReplay };

/** Deux joueurs sur la même carte, chacun la couleur de son équipe ; puis leurs zones, barre contre barre. */
function Comparaison({ chaleurs, teintes, quoi, titre, joueurs }: { chaleurs: Chaleur[]; teintes: Teinte[]; quoi: Quoi; titre: string; joueurs: JoueurDeReplay[] }) {
  const [zoneVoulue, setZone] = useState<string | null>(null);
  const [kill, setKill] = useState<EvenementDeReplay | null>(null);
  const couches = useMemo(() => chaleurs.map((c) => c.points), [chaleurs]);
  const zones = zonesChaudes(couches.flat()).map(({ zone }) => ({ zone, nombres: couches.map((points) => points.filter((p) => p.zone === zone).length) }));
  const zone = zones.some((z) => z.zone === zoneVoulue) ? zoneVoulue : null;
  const montre = couches.flat().find((p) => p.kill && p.kill === kill && (zone === null || p.zone === zone)) ?? null;
  const presence = quoi === "presence";
  // La présence se compare en part du temps de chacun, les kills et les morts en nombre.
  const valeur = (nombre: number, rang: number) => (presence ? (nombre / Math.max(1, couches[rang]!.length)) * 100 : nombre);
  const max = Math.max(1, ...zones.flatMap((z) => z.nombres.map(valeur)));
  return (
    <div className={COLONNES}>
      <div className="flex min-w-0 flex-col gap-2.5">
        <CarteDeChaleur couches={couches} teintes={teintes} titre={titre} zone={zone} montre={montre} joueurs={joueurs} onMontrer={setKill} />
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-doux">
          {chaleurs.map(({ joueur }, rang) => (
            <li key={joueur.joueur} className="flex items-center gap-2">
              <span aria-hidden="true" className={cn("h-2 w-14 rounded-full", teintes[rang]!.degrade)} />
              {joueur.prenom}
            </li>
          ))}
          {chaleurs.length === 2 && (
            <li className="flex items-center gap-2">
              {/* Le même mélange que sur la carte : il dépend des deux couleurs. */}
              <svg viewBox="0 0 24 8" aria-hidden="true" className="isolate h-2 w-6 overflow-hidden rounded-full">
                {teintes.map((teinte, rang) => <rect key={rang} width="24" height="8" fill={teinte.repere} className="mix-blend-screen" />)}
              </svg>
              Les deux au même endroit
            </li>
          )}
        </ul>
      </div>
      {chaleurs.length > 0 && (
        <section className="min-w-0 rounded-xl bg-plan p-4.5">
          <h3 className="titre text-3xl">Zone par zone</h3>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {chaleurs.map(({ joueur, points, sansLieu }, rang) => {
              const total = points.length + sansLieu;
              return (
                <li key={joueur.joueur} className="flex items-center gap-2">
                  <Repere teinte={teintes[rang]!} />
                  <span className="font-semibold">{joueur.prenom}</span>
                  <span className="text-doux">{total} {NOMS[quoi]}{total > 1 && "s"}{sansLieu > 0 && `, dont ${sansLieu} sans lieu connu`}</span>
                </li>
              );
            })}
          </ul>
          {zones.length === 0 ? (
            <p className="mt-3 text-doux">Rien avec ces filtres. Choisis un autre joueur ou un autre moment.</p>
          ) : (
            <ul className="-mx-2 mt-2">
              {zones.map(({ zone: nom, nombres }) => (
                <li key={nom}>
                  <button
                    type="button"
                    aria-pressed={nom === zone}
                    onClick={() => setZone(nom === zone ? null : nom)}
                    className={cn("grid min-h-12 w-full grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 rounded-lg px-2 text-left hover:bg-plan2", nom === zone && "bg-plan2 font-semibold")}
                  >
                    <span>{nom}</span>
                    <span className="flex flex-col">
                      {nombres.map((nombre, rang) => (
                        <span key={chaleurs[rang]!.joueur.joueur} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-3 text-sm">
                          <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-trait">
                            <rect width={(valeur(nombre, rang) / max) * 100} height="8" fill={teintes[rang]!.repere} />
                          </svg>
                          <span className="text-right tabular-nums"><span className="sr-only">{chaleurs[rang]!.joueur.prenom} : </span>{Math.round(valeur(nombre, rang))}{presence && " %"}</span>
                        </span>
                      ))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** Où l'on meurt, où l'on tue et où l'on passe son temps dans une game. Les filtres sont au-dessus : on voit la carte changer. */
export default function HeatmapFaille({ replay }: { replay: Replay }) {
  const [filtres, setFiltres] = useState<Filtres>({ quoi: "morts", cote: "blue", joueur: null, periode: "tout" });
  const [zoneVoulue, setZone] = useState<string | null>(null);
  const [kill, setKill] = useState<EvenementDeReplay | null>(null);
  /** Les numéros des joueurs comparés, deux au plus ; null hors comparaison. */
  const [compares, setCompares] = useState<number[] | null>(null);
  const { quoi, cote, joueur, periode } = filtres;
  const { points, sansLieu } = useMemo(() => chaleurDe(replay, filtres), [replay, filtres]);
  const couches = useMemo(() => [points], [points]);
  const chaleurs = useMemo(
    () => (compares ?? []).flatMap((numero) => {
      const compare = replay.joueurs.find((j) => j.joueur === numero);
      return compare ? [{ ...chaleurDe(replay, { quoi, cote: "tous", joueur: numero, periode }), joueur: compare }] : [];
    }),
    [replay, compares, quoi, periode],
  );
  const teintes = teintesDe(chaleurs.map((c) => c.joueur));
  // Un troisième joueur prend la place du deuxième : le premier reste.
  const comparer = (numero: number) => setCompares((avant) => (avant?.includes(numero) ? avant.filter((n) => n !== numero) : [...(avant ?? []).slice(0, 1), numero]));
  // Un filtre peut faire disparaître la zone ou le kill choisis : ils ne comptent que s'ils sont encore là.
  const zone = points.some((p) => p.zone === zoneVoulue) ? zoneVoulue : null;
  const montre = points.find((p) => p.kill && p.kill === kill && (zone === null || p.zone === zone)) ?? null;

  const choisi = replay.joueurs.find((j) => j.joueur === joueur);
  const titre = chaleurs.length === 2
    ? `Où ${VERBES[quoi][1]} ${chaleurs[0]!.joueur.prenom} et ${chaleurs[1]!.joueur.prenom}`
    : compares ? "Comparer deux joueurs" : `Où ${VERBES[quoi][choisi ? 0 : 1]} ${choisi?.prenom ?? CAMP[cote]}`;
  const total = points.length + sansLieu;
  // Une période que la game n'a pas atteinte n'est pas proposée.
  const periodes = (Object.keys(PERIODES) as Periode[]).filter((p) => PERIODES[p].de < replay.dureeMs || p === "tout");

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite" className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="titre text-4xl sm:text-5xl">{titre}</h2>
        {compares ? (
          chaleurs.length < 2 && <p className="text-doux">{chaleurs.length === 0 ? "Choisis deux joueurs." : "Choisis un deuxième joueur."}</p>
        ) : (
          <p className="text-doux">
            {total} {NOMS[quoi]}{total > 1 && "s"}
            {sansLieu > 0 && `, dont ${sansLieu} sans lieu connu`}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap gap-x-8 gap-y-1">
          <Seg label="Afficher" options={QUOI} valeur={quoi} onChange={(v) => setFiltres({ ...filtres, quoi: v })} />
          {!compares && <Seg label="Équipe" options={COTES} valeur={cote} onChange={(v) => setFiltres({ ...filtres, cote: v, joueur: null })} />}
          {periodes.length > 2 && (
            <Seg label="Moment de la game" options={periodes.map((p) => [p, PERIODES[p].nom] as const)} valeur={periode} onChange={(v) => setFiltres({ ...filtres, periode: v })} />
          )}
          <button type="button" aria-pressed={compares !== null} onClick={() => setCompares(compares ? null : joueur === null ? [] : [joueur])} className="seg inline-flex items-center gap-2">
            <UsersIcon aria-hidden="true" className="size-4.5" />
            Comparer
          </button>
        </div>
        <ChoixDuJoueur
          joueurs={replay.joueurs.filter((j) => compares || cote === "tous" || j.side === cote)}
          valeur={compares ? null : joueur}
          onChange={(v) => (compares ? v !== null && comparer(v) : setFiltres({ ...filtres, joueur: v }))}
          compares={compares}
          teintes={teintes}
        />
      </div>
      {compares ? (
        <Comparaison chaleurs={chaleurs} teintes={teintes} quoi={quoi} titre={titre} joueurs={replay.joueurs} />
      ) : (
        <div className={COLONNES}>
          <div className="flex min-w-0 flex-col gap-2.5">
            <CarteDeChaleur couches={couches} titre={titre} zone={zone} montre={montre} joueurs={replay.joueurs} onMontrer={setKill} />
            <Legende quoi={quoi} points={points} />
          </div>
          <Zones points={points} joueurs={replay.joueurs} presence={quoi === "presence"} zone={zone} montre={montre} onZone={setZone} onMontrer={setKill} />
        </div>
      )}
    </div>
  );
}

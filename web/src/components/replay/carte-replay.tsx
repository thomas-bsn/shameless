import { useId, useLayoutEffect, useRef } from "react";
import { EffetsDeCarte } from "@/components/replay/effets-de-carte";
import { DETAIL_VERS_OBJECTIF } from "@/components/replay/evenement";
import { IconeObjectifSvg } from "@/components/icones-de-jeu/icone-objectif";
import { type Lecteur, useInstant, usePistes } from "@/lib/lecteur-de-replay";
import { carreUrl } from "@/lib/images-de-champion";
import { COTE_CARTE, ecarter, type Lieu, placeA, type Replay, surLaCarte } from "@/lib/replay";
import { useLargeur } from "@/lib/use-largeur";
import { cn } from "@/lib/utils";

export const CARTE_URL = "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/map/map11.png";

export interface Cadrage {
  centre: Lieu;
  zoom: number;
}

/** Les kills et objectifs qui viennent de tomber, là où ils sont tombés. */
function Traces({ replay, lecteur, echelle }: { replay: Replay; lecteur: Lecteur; echelle: number }) {
  // Une trace reste une seconde à l'écran, quelle que soit la vitesse.
  const recents = useInstant(lecteur, ({ t, vitesse }) =>
    replay.evenements.flatMap((e, i) => (e.t <= t && t - e.t < vitesse * 1000 && e.x !== null && e.y !== null ? [i] : [])).join(),
  );
  return recents
    .split(",")
    .filter(Boolean)
    .map((i) => {
      const e = replay.evenements[Number(i)]!;
      const [x, y] = surLaCarte(e.x!, e.y!);
      const objectif = e.detail && DETAIL_VERS_OBJECTIF[e.detail];
      return (
        <g key={i} transform={`translate(${x} ${y}) scale(${echelle})`} className={e.side === "blue" ? "stroke-bleu" : e.side === "red" ? "stroke-rouge" : "stroke-doux"}>
          <circle r="22" strokeWidth="2" className="trace-replay fill-none" />
          {e.type !== "kill" && objectif && <IconeObjectifSvg objectif={objectif} equipe={e.side === "red" ? 200 : 100} cx={0} cy={0} taille={26} />}
        </g>
      );
    });
}

/** La carte vue du dessus. Les pions bougent hors de React, à chaque image. */
export function CarteReplay({
  replay,
  lecteur,
  cadrage,
  repere = null,
  className,
}: {
  replay: Replay;
  lecteur: Lecteur;
  /** Sans cadrage, toute la carte est visible. */
  cadrage?: Cadrage;
  /** Le numéro du joueur à faire ressortir. */
  repere?: number | null;
  className?: string;
}) {
  const id = useId();
  const pistes = usePistes(replay);
  const largeur = useLargeur();
  const etroit = largeur < 640;
  const zoom = cadrage?.zoom ?? 1;
  const echelle = (etroit ? 1.4 : 1) / (zoom > 1 ? zoom * 0.95 : 1);
  const camera = useRef<SVGGElement>(null);
  const pions = useRef<(SVGGElement | null)[]>([]);

  useLayoutEffect(() => {
    const g = camera.current!;
    if (!cadrage) return void (g.style.transform = "none");
    // La caméra ne sort pas de la carte, quelle que soit la forme du cadre.
    const { width, height } = g.ownerSVGElement!.getBoundingClientRect();
    const ratio = width / height || 1;
    const borner = (v: number, vu: number) => Math.max(vu, Math.min(COTE_CARTE - vu, v));
    const demi = COTE_CARTE / 2 / cadrage.zoom;
    const [x, y] = surLaCarte(cadrage.centre.x, cadrage.centre.y);
    g.style.transform = `translate(256px, 256px) scale(${cadrage.zoom}) translate(${-borner(x, demi * Math.min(1, ratio))}px, ${-borner(y, demi * Math.min(1, 1 / ratio))}px)`;
  }, [cadrage, largeur]);

  useLayoutEffect(() => {
    const dessiner = () => {
      const places = pistes.map((piste) => placeA(piste, lecteur.t));
      const vivants = places.flatMap((p, i) => (p && !p.mort ? [i] : []));
      const ecartes = ecarter(vivants.map((i) => surLaCarte(places[i]!.x, places[i]!.y)), 24 * echelle);
      places.forEach((place, i) => {
        const pion = pions.current[i];
        if (!pion) return;
        pion.toggleAttribute("data-absent", !place);
        pion.toggleAttribute("data-mort", !!place?.mort);
        if (!place) return;
        const [x, y] = place.mort ? surLaCarte(place.x, place.y) : ecartes[vivants.indexOf(i)]!;
        pion.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      });
    };
    dessiner();
    return lecteur.abonner(dessiner);
  }, [lecteur, pistes, echelle]);

  return (
    <svg viewBox="0 0 512 512" preserveAspectRatio="xMidYMid slice" role="img" aria-label="La carte de la game, avec la place estimée des dix joueurs" className={cn("scene block bg-black", className)}>
      <g ref={camera} className="camera-replay">
        <image href={CARTE_URL} width="512" height="512" className="fond-de-carte" />
        <EffetsDeCarte replay={replay} pistes={pistes} lecteur={lecteur} />
        <Traces replay={replay} lecteur={lecteur} echelle={echelle} />
        {replay.joueurs.map((j, i) => (
          <g key={j.joueur} ref={(g) => void (pions.current[i] = g)} className={cn("pion-replay", j.side === "blue" ? "stroke-bleu" : "stroke-rouge", repere !== null && repere !== j.joueur && "opacity-35")}>
            <title>{j.prenom}</title>
            <g ref={(g) => void g?.style.setProperty("transform", `scale(${echelle})`)} className="taille-de-pion">
            <clipPath id={`${id}${j.joueur}`}>
              <circle r="12" />
            </clipPath>
            <circle r="13" className="fill-plan2 stroke-none" />
            {j.championId ? (
              <image href={carreUrl(j.championId)} x="-13" y="-13" width="26" height="26" clipPath={`url(#${id}${j.joueur})`} />
            ) : (
              <text textAnchor="middle" y="5" className="fill-white stroke-none text-[13px] font-bold">{j.prenom[0]}</text>
            )}
            <circle r="12.5" strokeWidth={repere === j.joueur ? 4 : 2.5} className="fill-none" />
            <path d="M-7 -7 L7 7 M7 -7 L-7 7" strokeWidth="3" strokeLinecap="round" className="croix" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}

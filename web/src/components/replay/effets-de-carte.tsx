import { useLayoutEffect, useMemo, useRef } from "react";
import type { Lecteur } from "@/lib/lecteur-de-replay";
import { reduireLesAnimations } from "@/lib/anime";
import { type Lieu, type Replay, surLaCarte, type Troncon } from "@/lib/replay";
import { BATIMENTS, chutes, etatDuBatiment, trainee } from "@/lib/replay-effets";
import { cn } from "@/lib/utils";

/** Une traînée en fuseau : fine à son début, large au ras du joueur. */
function fuseau(points: Lieu[]): string {
  const carte = points.map((p) => surLaCarte(p.x, p.y));
  const bords = carte.map(([x, y], i) => {
    const [ax, ay] = carte[Math.max(0, i - 1)]!;
    const [bx, by] = carte[Math.min(carte.length - 1, i + 1)]!;
    const longueur = Math.hypot(bx - ax, by - ay) || 1;
    const demi = (3.2 * i) / (carte.length - 1);
    return [x, y, (-(by - ay) / longueur) * demi, ((bx - ax) / longueur) * demi] as const;
  });
  const aller = bords.map(([x, y, dx, dy]) => `${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`);
  const retour = bords.map(([x, y, dx, dy]) => `${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}`).reverse();
  return `M${[...aller, ...retour].join("L")}Z`;
}

/** Les traînées des dix joueurs et les bâtiments, qui tombent à l'heure de la timeline. */
export function EffetsDeCarte({ replay, pistes, lecteur }: { replay: Replay; pistes: Troncon[][]; lecteur: Lecteur }) {
  const tombeesA = useMemo(() => chutes(replay.evenements), [replay]);
  const trainees = useRef<(SVGPathElement | null)[]>([]);
  const batiments = useRef<(SVGElement | null)[]>([]);
  useLayoutEffect(() => {
    const dessiner = () => {
      BATIMENTS.forEach((b, i) => batiments.current[i]?.toggleAttribute("data-tombe", !etatDuBatiment(b, tombeesA[i]!, lecteur.t).debout));
      if (reduireLesAnimations()) return;
      pistes.forEach((piste, i) => {
        const points = trainee(piste, lecteur.t, 5000 + lecteur.vitesse * 250);
        trainees.current[i]?.setAttribute("d", points.length > 0 ? fuseau(points) : "");
      });
    };
    dessiner();
    return lecteur.abonner(dessiner);
  }, [lecteur, pistes, tombeesA]);
  return (
    <>
      {BATIMENTS.map(({ type, side, x, y }, i) => {
        const [cx, cy] = surLaCarte(x, y);
        const rayon = type === "nexus" ? 9 : type === "inhibiteur" ? 5 : 4.5;
        return (
          <g key={i} className={side === "blue" ? "fill-bleu stroke-bleu" : "fill-rouge stroke-rouge"}>
            {type === "inhibiteur" ? (
              <circle ref={(b) => void (batiments.current[i] = b)} cx={cx} cy={cy} r={rayon} className="batiment-2d stroke-none" />
            ) : (
              <path ref={(b) => void (batiments.current[i] = b)} d={`M${cx} ${cy - rayon}l${rayon} ${rayon}l${-rayon} ${rayon}l${-rayon} ${-rayon}Z`} className="batiment-2d stroke-none" />
            )}
            <circle cx={cx} cy={cy} r="26" strokeWidth="3" className="eclat-2d fill-none" />
          </g>
        );
      })}
      {replay.joueurs.map((j, i) => (
        <path key={j.joueur} ref={(p) => void (trainees.current[i] = p)} className={cn("opacity-55", j.side === "blue" ? "fill-bleu" : "fill-rouge")} />
      ))}
    </>
  );
}

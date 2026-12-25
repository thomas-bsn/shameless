import { useMemo } from "react";
import type { Conduite } from "@/components/replay/carte-3d";
import { usePistes } from "@/lib/lecteur-de-replay";
import { APRES, AVANT, type Regie } from "@/lib/regie";
import { placeA, type Replay, surLaCarte } from "@/lib/replay";

/** Au-delà, un joueur du combat est déjà ailleurs : la caméra ne le suit plus. */
const PRES_DU_COMBAT = 2600;

export interface Cadre {
  /** La distance pendant une action, en part de la vue d'ensemble. */
  distance: number;
  elevation: number;
  /** De combien la caméra tourne pendant une action, en radians. */
  balayage: number;
  /** De combien viser au-delà de l'action, en part de la distance ; négatif pour la remonter dans l'image. */
  audela: number;
}

/** La caméra du réalisateur : elle suit les joueurs de l'action choisie par la régie, et tourne lentement autour. */
export function useConduite(replay: Replay, a: (t: number) => Regie, cadre: Cadre): Conduite {
  const pistes = usePistes(replay);
  return useMemo(
    () => (t, depart) => {
      const m = a(t).principale;
      // Entre deux actions, la vue d'ensemble dérive à peine.
      if (!m?.centre) return { azimut: 0.16 * Math.sin(t / 95_000) };
      const { centre } = m;
      const numeros = new Set(m.evenements.flatMap((e) => [e.tueur, e.victime, ...e.assistants]));
      const acteurs = replay.joueurs.flatMap((j, i) => {
        const place = numeros.has(j.joueur) ? placeA(pistes[i]!, t) : null;
        return place && Math.hypot(place.x - centre.x, place.y - centre.y) < PRES_DU_COMBAT ? [place] : [];
      });
      const vise = [centre, ...acteurs];
      const [x, y] = surLaCarte(vise.reduce((s, p) => s + p.x, 0) / vise.length, vise.reduce((s, p) => s + p.y, 0) / vise.length);
      const avancee = (t - m.de + AVANT) / (m.a - m.de + AVANT + APRES);
      // Chaque moment a son angle, toujours le même d'une lecture à l'autre.
      const sens = Math.round(m.de / 1000) % 2 ? 1 : -1;
      const distance = depart.distance * cadre.distance;
      const azimut = sens * (0.55 - avancee * cadre.balayage);
      const loin = distance * cadre.audela;
      return { x: x - Math.sin(azimut) * loin, y: y - Math.cos(azimut) * loin, distance, azimut, elevation: cadre.elevation };
    },
    [replay, pistes, a, cadre],
  );
}

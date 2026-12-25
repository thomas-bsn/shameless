import type { ReglagesVifs } from "@/components/replay/faille-3d";
import type { Pose } from "@/components/replay/pions-3d";

/** Ce qu'on voit : la scène ne s'occupe que de la caméra et du moment où dessiner. */
export interface Monde {
  /** La hauteur du sol en un point de la carte (0 à 512). */
  hauteur: (x: number, y: number) => number;
  /** L'écart entre deux pions, en largeurs de pion. */
  ecart: number;
  /** Pose tout ce qui dépend de l'instant lu ; `ecoule` est le temps réel depuis l'image d'avant, en ms. */
  animer: (poses: (Pose | null)[], azimut: number, ecoule: number) => void;
  /** Change la lumière et ce qu'on affiche, sans reconstruire la carte. */
  regler: (reglages: ReglagesVifs) => void;
  rendre: (ecoule: number) => void;
  redimensionner: (l: number, h: number) => void;
  detruire: () => void;
}

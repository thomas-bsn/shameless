import {
  ChevronsUpIcon,
  CoinsIcon,
  CrosshairIcon,
  EyeIcon,
  EyeOffIcon,
  FlameIcon,
  LandmarkIcon,
  PieChartIcon,
  ShieldIcon,
  SkullIcon,
  SwordIcon,
  SwordsIcon,
  TimerIcon,
  TowerControlIcon,
  WandSparklesIcon,
  ZapIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import { IconeObjectif, type Objectif } from "./icone-objectif";

/** Une icône décorative : le nom de la mesure est toujours écrit à côté. */
export type IconeDeMesure = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/** L'icône officielle d'un objectif, en gris : ici elle ne dit pas l'équipe. */
const iconeDObjectif = (objectif: Objectif): IconeDeMesure =>
  function IconeNeutre({ className }) {
    return (
      <span aria-hidden className={cn("block", className)}>
        <IconeObjectif objectif={objectif} className="block size-full scale-125 brightness-200 grayscale" />
      </span>
    );
  };

/** Une mesure a la même icône partout sur la page d'une game. */
export const ICONES_DE_MESURE = {
  kda: SwordsIcon,
  kills: SkullIcon,
  cs: CrosshairIcon,
  or: CoinsIcon,
  niveau: ChevronsUpIcon,
  degats: FlameIcon,
  subis: ShieldIcon,
  objectifs: LandmarkIcon,
  tours: iconeDObjectif("tourelle"),
  dragons: iconeDObjectif("dragon"),
  barons: iconeDObjectif("baron"),
  parMinute: TimerIcon,
  part: PieChartIcon,
  vision: EyeIcon,
  posees: EyeIcon,
  detruites: EyeOffIcon,
  controle: TowerControlIcon,
  physiques: SwordIcon,
  magiques: WandSparklesIcon,
  bruts: ZapIcon,
};

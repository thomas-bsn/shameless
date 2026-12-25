import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { ciel, flocons } from "./aurore";
import { poudreuse } from "./poudreuse";

function Toile({ monter, className }: { monter: (toile: HTMLCanvasElement) => () => void; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => monter(ref.current!), [monter]);
  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none fixed inset-0 size-full", className)} />;
}

/** Le décor de Noël de toutes les pages : une aurore boréale derrière, des flocons devant, sans gêner les clics. */
export const Decor = () => (
  <>
    <Toile monter={ciel} className="-z-10" />
    <Toile monter={flocons} className="z-30" />
  </>
);

/** Sur les accueils seulement : la neige qui s'accumule sur le titre et les boutons marqués `data-neige`. Ailleurs, elle gênerait la lecture. */
export const Poudreuse = () => <Toile monter={poudreuse} className="z-30" />;

/** Un poro assis sur les boutons de l'accueil, servi par CommunityDragon comme les autres images du jeu. */
export const Poro = ({ className }: { className?: string }) => (
  <img
    src="https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/loadouts/summoneremotes/events/winterblessed/em_delightful_snowflakes_inventory.png"
    alt=""
    className={cn("poro pointer-events-none select-none", className)}
  />
);

const sapin = ([x, y, h]: readonly [number, number, number]) => (
  <path key={x} d={`M${x} ${y - h}l${h * 0.2} ${h * 0.34}h-${h * 0.08}l${h * 0.16} ${h * 0.3}h-${h * 0.1}l${h * 0.18} ${h * 0.36}h-${h * 0.72}l${h * 0.18}-${h * 0.36}h-${h * 0.1}l${h * 0.16}-${h * 0.3}h-${h * 0.08}Z`} />
);
const LOIN = [[90, 118, 78], [150, 122, 54], [420, 96, 66], [980, 104, 84], [1050, 106, 58], [1340, 120, 90]] as const;
const PRES = [[40, 132, 60], [205, 126, 88], [480, 104, 48], [905, 112, 56], [1110, 116, 72], [1270, 128, 60]] as const;

/** La colline enneigée au-dessus du pied de page. */
export function Colline() {
  return (
    <svg aria-hidden viewBox="0 0 1440 150" preserveAspectRatio="xMidYMax slice" className="block h-28 w-full sm:h-36">
      <g className="fill-[#10234a]">{LOIN.map(sapin)}</g>
      <g className="fill-[#17305a]">{PRES.map(sapin)}</g>
      <path d="M0 128C160 96 320 84 520 98s330 34 520 10 300 2 400 16v26H0Z" fill="#b9cdec" />
      <path d="M0 140c220-24 420-8 640-4s520-26 800-6v20H0Z" fill="#eaf2ff" />
    </svg>
  );
}

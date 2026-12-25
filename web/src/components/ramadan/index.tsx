import { useEffect, useRef } from "react";
import { boucle, calme } from "@/components/noel/boucle";

/** Le ciel de toutes les pages : la nuit tombée sur la médina. */
export const Ciel = () => <div aria-hidden className="ciel-medina" />;

/** Un fanous : laiton ajouré et verres de couleur, dessiné une fois, suspendu à plusieurs hauteurs. */
function Fanous({ verre, id }: { verre: [string, string]; id: string }) {
  return (
    <svg viewBox="0 0 120 230" className="block w-full overflow-visible">
      <defs>
        <linearGradient id={`l${id}`} x1="0" x2="1"><stop offset="0" stopColor="#5c3a14" /><stop offset=".28" stopColor="#f6d58c" /><stop offset=".5" stopColor="#b37a2e" /><stop offset=".78" stopColor="#ffe2a0" /><stop offset="1" stopColor="#4c2e0f" /></linearGradient>
        <radialGradient id={`v${id}`} cx=".5" cy=".62" r=".75"><stop offset="0" stopColor="#fffbe6" /><stop offset=".22" stopColor="#ffdf8e" /><stop offset=".55" stopColor={verre[0]} /><stop offset="1" stopColor={verre[1]} /></radialGradient>
      </defs>
      <circle cx="60" cy="9" r="7" fill="none" stroke={`url(#l${id})`} strokeWidth="3.5" />
      <path d="M57 15h6l2 9h-10z" fill={`url(#l${id})`} />
      <path d="M60 22c5 9 26 15 30 40H30c4-25 25-31 30-40Z" fill={`url(#l${id})`} />
      {[42, 51, 60, 69, 78].map((x) => <path key={x} d={`M${x - 2.4} 56v-7a2.4 3.4 0 0 1 4.8 0v7Z`} fill="#ffd98a" />)}
      <path d="M22 62h76l-7 9H29Z" fill={`url(#l${id})`} />
      <path d="M29 71h62l9 78-17 28H37L20 149Z" fill={`url(#v${id})`} />
      <g fill="none" stroke={`url(#l${id})`} strokeWidth="3">
        <path d="M29 71 20 149l17 28M91 71l9 78-17 28M46 71l-5 78 8 28M74 71l5 78-8 28M20 149h80" />
      </g>
      <g fill="none" stroke="#7a4b18" strokeWidth="1.6" opacity=".85">
        <path d="M60 92l5 9 10-3-3 10 9 5-9 5 3 10-10-3-5 9-5-9-10 3 3-10-9-5 9-5-3-10 10 3Z" />
        <circle cx="60" cy="113" r="6" />
        <path d="M41 149c0-16 38-16 38 0M24 132l16 17M96 132l-16 17M27 90l17 14M93 90 76 104" />
      </g>
      <path d="M33 177h54l-6 10H39Z" fill={`url(#l${id})`} />
      <path d="M44 187h32c-2 10-10 12-16 22-6-10-14-12-16-22Z" fill={`url(#l${id})`} />
      <circle cx="60" cy="213" r="3.5" fill="#f6d58c" />
    </svg>
  );
}
const VERRES = {
  ambre: ["#f59a2d", "#8a3a0a"],
  grenat: ["#e5533f", "#5d0f1a"],
  emeraude: ["#2fb98a", "#07382f"],
  saphir: ["#4a7fe0", "#111c56"],
} satisfies Record<string, [string, string]>;
/** De gauche à droite. Place, taille et profondeur sont dans ramadan.css : `corde` en % de la hauteur, `largeur` en pixels, comme là-bas. */
const LANTERNES = [
  { x: 36, corde: 4, largeur: 44, verre: "ambre" },
  { x: 44, corde: 21, largeur: 74, verre: "emeraude" },
  { x: 53, corde: 6, largeur: 58, verre: "grenat" },
  { x: 62, corde: 30, largeur: 124, verre: "ambre" },
  { x: 74, corde: 8, largeur: 82, verre: "saphir" },
  { x: 82, corde: 37, largeur: 98, verre: "grenat" },
  { x: 92, corde: 14, largeur: 112, verre: "emeraude" },
] as const;

/** Sur les accueils : chaque lanterne est un pendule, qu'un courant d'air berce et que la souris pousse. */
export function Lanternes() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (calme()) return;
    const boites = [...ref.current!.children] as HTMLElement[];
    const pendules = LANTERNES.map((_, i) => ({ angle: Math.sin(i * 2.1) * 0.05, vitesse: 0 }));
    const souris = { x: -9999, y: 0, dx: 0 };
    const bouge = (e: PointerEvent) => Object.assign(souris, { x: e.clientX, y: e.clientY, dx: e.movementX });
    window.addEventListener("pointermove", bouge);
    const arret = boucle((t, dt) => {
      const s = dt / 1000;
      LANTERNES.forEach((l, i) => {
        const p = pendules[i]!;
        const longueur = (l.corde * window.innerHeight) / 100 + l.largeur * 1.7;
        const x = (l.x / 100) * window.innerWidth - Math.sin(p.angle) * longueur;
        const poussee = souris.y < longueur + 220 ? Math.exp(-(((souris.x - x) / 150) ** 2)) * souris.dx * 0.0042 : 0;
        p.vitesse += ((-2880 / longueur) * Math.sin(p.angle) - p.vitesse * 0.55 + Math.sin(t / 1900 + i * 1.7) * 0.07) * s - poussee;
        p.angle = Math.max(-0.7, Math.min(0.7, p.angle + p.vitesse * s));
        boites[i]!.style.transform = `rotate(${p.angle}rad)`;
      });
      souris.dx *= 0.8;
    });
    return () => {
      arret();
      window.removeEventListener("pointermove", bouge);
    };
  }, []);
  return (
    <div ref={ref} aria-hidden className="lanternes">
      {LANTERNES.map(({ x, verre }) => (
        <div key={x} className={verre}>
          <i />
          <span />
          <Fanous verre={VERRES[verre]} id={`fanous-${x}`} />
        </div>
      ))}
    </div>
  );
}

/** x, largeur et hauteur de chaque maison. */
const MAISONS = [[0, 90, 46], [90, 70, 62], [160, 110, 40], [270, 64, 74], [334, 96, 50], [430, 80, 34], [510, 120, 58], [630, 70, 44], [700, 100, 66], [800, 84, 38], [884, 110, 54], [994, 66, 72], [1060, 120, 42], [1180, 80, 60], [1260, 90, 36], [1350, 90, 56]];

/** La médina allumée au-dessus du pied de page. */
export function Medina() {
  return (
    <svg aria-hidden viewBox="0 0 1440 170" preserveAspectRatio="xMidYMax slice" className="block h-36 w-full">
      <g fill="#241129"><path d="M560 112V86c0-38 34-46 44-66 10 20 44 28 44 66v26ZM598 22h12v-14h-12ZM240 112V34l9-12 9 12v78ZM1010 112V28l10-14 10 14v84ZM1090 112V92c0-26 22-32 30-46 8 14 30 20 30 46v20Z" /></g>
      <g fill="#170b1d">{MAISONS.map(([x, l, h]) => <path key={x} d={`M${x} 170V${170 - h - 24}h${l}V170Z`} />)}</g>
      <g fill="#ffb54d">{MAISONS.flatMap(([x, l, h], i) => Array.from({ length: Math.floor(l / 26) }, (_, j) => ((i * 7 + j * 5) % 3 ? <path key={`${x}${j}`} d={`M${x + 12 + j * 25} ${170 - h + 6 + ((i + j) % 2) * 14}v-7a4 5 0 0 1 8 0v7Z`} opacity={0.5 + ((i + j) % 3) * 0.22} /> : null)))}</g>
    </svg>
  );
}

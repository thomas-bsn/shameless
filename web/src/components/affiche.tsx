import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { cn } from "@/lib/utils";

export type EquipeDeSerie = "A" | "B";

export interface Lame {
  playerId: number;
  prenom: string;
  champion?: string | null;
  /** Sous le nom : le rôle, le champion… */
  sous?: ReactNode;
  /** Au-dessus du nom : MVP, capitaine… */
  dessus?: ReactNode;
}

/**
 * L'affiche d'une game ou d'une Série : les deux Équipes en lames penchées, le score entre les deux. Quand il y a un
 * gagnant, l'autre camp s'éteint et le MVP prend la place.
 */
export function Affiche({
  equipes,
  score,
  nomDuScore = "Score de la série",
  manches,
  legende,
  bleu,
  gagnant,
  mvp,
}: {
  equipes: Record<EquipeDeSerie, Lame[]>;
  /** null quand on ne le connaît pas. */
  score: [number, number] | null;
  nomDuScore?: string;
  /** Le nombre de victoires à atteindre, en barrettes sous chaque chiffre. */
  manches?: number;
  legende: ReactNode;
  /** L'Équipe du côté bleu ; sans côté connu, les lames restent neutres. */
  bleu?: EquipeDeSerie;
  gagnant?: EquipeDeSerie | null;
  mvp?: number;
}) {
  const camp = (equipe: EquipeDeSerie) => (
    <ul
      aria-label={`Équipe ${equipe}`}
      className={cn("camp relative", equipe.toLowerCase(), !bleu ? "sans-cote" : equipe === bleu ? "cote-bleu" : "cote-rouge", gagnant && gagnant !== equipe && "perdu")}
    >
      {equipes[equipe].map((j) => (
        <li key={j.playerId} className={cn("lame", gagnant && j.playerId === mvp && "grande mvp")}>
          <Link to="/joueurs/$playerId" params={{ playerId: String(j.playerId) }} className="absolute inset-0">
            <PortraitJoueur playerId={j.playerId} prenom={j.prenom} champion={j.champion} className="image" />
            <span className="bas flex flex-col gap-1">
              {j.dessus}
              <span className="nom titre block truncate text-[clamp(26px,2.5vw,46px)]">{j.prenom}</span>
              {j.sous && <span className="flex items-center gap-1.5 truncate text-sm text-zinc-200">{j.sous}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const teinte = (equipe: EquipeDeSerie) => (!bleu ? "text-white" : equipe === bleu ? "text-bleu" : "text-rouge");

  return (
    <div className="affiche entree">
      {camp("A")}
      <div className="lame-score">
        <div className="contenu">
          <img src="/logo.png" alt="" className="hidden size-14 rounded-full object-cover md:block" />
          {!score && <p className="titre text-6xl text-doux">vs</p>}
          {score && <p
            aria-label={nomDuScore}
            className="flex items-start justify-center gap-6 text-[84px] md:flex-col md:items-center md:text-[clamp(110px,17vh,190px)]"
          >
            {(["A", "B"] as const).map((equipe, i) => (
              <span key={equipe} className={cn("flex flex-col items-center gap-3", gagnant && gagnant !== equipe && "opacity-35")}>
                {i === 1 && <span className="sr-only"> – </span>}
                <span className={cn("titre tampon", teinte(equipe))}>{score[i]}</span>
                {manches && (
                  <span aria-hidden className="flex gap-1.5">
                    {Array.from({ length: manches }, (_, k) => (
                      <span key={k} className={cn("h-2 w-5", k < score[i]! ? "bg-white" : "bg-white/20")} />
                    ))}
                  </span>
                )}
              </span>
            ))}
          </p>}
          <div className="px-2 text-center text-[15px] leading-snug">{legende}</div>
        </div>
      </div>
      {camp("B")}
    </div>
  );
}

/** Le nombre de victoires qui gagne une Série. */
export const victoiresPourGagner = (format: number) => Math.floor(format / 2) + 1;

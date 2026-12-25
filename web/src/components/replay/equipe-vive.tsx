import type { ReactNode } from "react";
import { IconeRole, type Role } from "@/components/icones-de-jeu/icone-role";
import { BASE_ICONES_D_OBJECTIFS } from "@/components/icones-de-jeu/icone-objectif";
import { PhotoDeChampion } from "@/components/replay/evenement";
import { millierLabel } from "@/lib/game";
import { type Lecteur, useAttente, useBilan, useInstant, usePistes } from "@/lib/lecteur-de-replay";
import type { Cote, JoueurDeReplay, Replay, Troncon } from "@/lib/replay";
import { serieDeKills } from "@/lib/replay-effets";
import { cn } from "@/lib/utils";

/** Le rôle de chaque joueur du replay, quand la fiche de la game le connaît. */
export type Roles = Record<number, Role | null>;

/** Un nombre qui claque quand il change. */
export function Compteur({ valeur, className }: { valeur: ReactNode; className?: string }) {
  return (
    <span key={String(valeur)} className={cn("tampon inline-block tabular-nums", className)}>
      {valeur}
    </span>
  );
}

function Mesure({ icone, nom, children }: { icone: "gold" | "minions"; nom: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <img src={`${BASE_ICONES_D_OBJECTIFS}/icon_${icone}.png`} alt={nom} className="size-3.5 object-contain opacity-80" />
      {children}
    </span>
  );
}

function Ligne({ replay, lecteur, joueur, piste, role, repere, onReperer, sansStats }: { replay: Replay; lecteur: Lecteur; joueur: JoueurDeReplay; piste: Troncon[]; role?: Role | null; repere: boolean; onReperer: () => void; sansStats?: boolean }) {
  const bilan = useBilan(replay, joueur.joueur, lecteur);
  const attente = useAttente(piste, lecteur);
  // Sa part d'attente restante : le voile descend jusqu'au retour.
  const voile = useInstant(lecteur, ({ t }) => {
    const mort = piste.findLast((x) => x.de <= t);
    return mort?.retourA ? Math.ceil(((mort.retourA - t) / (mort.retourA - mort.de)) * 20) * 5 : 0;
  });
  const serie = useInstant(lecteur, ({ t, vitesse }) => {
    const i = replay.evenements.findLastIndex((e) => e.t <= t && e.type === "kill" && e.tueur === joueur.joueur);
    return i >= 0 && t - replay.evenements[i]!.t < 6000 + vitesse * 400 ? serieDeKills(replay.evenements, i) : 0;
  });
  const rouge = joueur.side === "red";
  return (
    <li className="min-w-0 flex-1">
      <button
        type="button"
        aria-pressed={repere}
        title="Faire ressortir sur la carte"
        onClick={onReperer}
        className={cn("flex w-full flex-col items-center gap-2 rounded-lg p-1 text-center hover:bg-white/8 lg:flex-row lg:gap-4 lg:p-2 lg:text-left", rouge && "lg:flex-row-reverse lg:text-right", repere && "bg-white/12")}
      >
        <span className="relative block h-14 w-full max-w-14 shrink-0 lg:h-17 lg:w-15 lg:max-w-none">
          <span className={cn("absolute inset-0 -skew-x-[7deg] overflow-hidden border-b-4", rouge ? "border-rouge" : "border-bleu")}>
            <PhotoDeChampion joueur={joueur} className={cn("absolute inset-y-0 -left-[12%] h-full w-[124%] max-w-none skew-x-[7deg] transition-[filter] duration-300", attente > 0 && "grayscale")} />
            <span ref={(v) => void v?.style.setProperty("height", `${voile}%`)} className="absolute inset-x-0 top-0 bg-black/75" />
            {attente > 0 ? (
              <span className="titre absolute inset-0 flex skew-x-[7deg] items-center justify-center text-3xl [text-shadow:0_0_8px_#000,0_0_3px_#000]">
                <span className="sr-only">Mort, retour dans </span>
                {attente}
              </span>
            ) : (
              bilan.morts > 0 && <span key={bilan.morts} aria-hidden className="eclair" />
            )}
          </span>
          {role && <IconeRole role={role} className={cn("absolute -top-1 size-5 rounded bg-fond p-0.5", rouge ? "-right-1" : "-left-1")} />}
          {serie > 1 && (
            <span className={cn("titre tampon absolute -bottom-1 rounded bg-or px-1.5 py-0.5 text-lg text-black", rouge ? "-left-2" : "-right-2")}>
              <span className="sr-only">Série de kills </span>×{serie}
            </span>
          )}
        </span>
        <span className="max-w-full min-w-0">
          <span className="titre block truncate pt-0.5 text-lg leading-5 lg:text-2xl lg:leading-6">{joueur.prenom}</span>
          {!sansStats && <><span className="block text-sm font-medium whitespace-nowrap lg:text-base">
            <span className="sr-only">Kills, morts, assists : </span>
            <Compteur valeur={bilan.kills} />/<Compteur valeur={bilan.morts} />/<Compteur valeur={bilan.assists} />
          </span>
          <span className={cn("hidden gap-2.5 text-sm whitespace-nowrap text-doux lg:flex", rouge && "justify-end")}>
            <Mesure icone="gold" nom="Or">{millierLabel(bilan.or)}</Mesure>
            <Mesure icone="minions" nom="CS">{bilan.cs ?? "–"}</Mesure>
          </span></>}
        </span>
      </button>
    </li>
  );
}

/** Une équipe à côté de la carte : en colonne sur ordinateur, en ligne sur téléphone. */
export function EquipeVive({ replay, lecteur, side, roles, repere, onReperer, sansStats, className }: { replay: Replay; lecteur: Lecteur; side: Cote; roles?: Roles; repere: number | null; onReperer: (joueur: number | null) => void; sansStats?: boolean; className?: string }) {
  const pistes = usePistes(replay);
  return (
    <ul aria-label={side === "blue" ? "Équipe bleue" : "Équipe rouge"} className={cn("flex gap-1 lg:flex-col lg:justify-center lg:gap-2", className)}>
      {replay.joueurs.map((j, i) =>
        j.side === side ? (
          <Ligne key={j.joueur} replay={replay} lecteur={lecteur} joueur={j} piste={pistes[i]!} sansStats={sansStats} role={roles?.[j.joueur]} repere={repere === j.joueur} onReperer={() => onReperer(repere === j.joueur ? null : j.joueur)} />
        ) : null,
      )}
    </ul>
  );
}

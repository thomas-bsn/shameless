import type { ReactNode } from "react";
import type { Schemas } from "@/api/client";
import type { IconeDeMesure } from "@/components/icones-de-jeu/icones-de-mesure";
import { useChampions } from "@/lib/draft-champions-queries";
import { posteLabel } from "@/lib/game";
import { sideBorderClass } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

export type Participant = Schemas["GameHistoryParticipantDto"];
export type Side = "blue" | "red";

export const sideName = (side: Side) => (side === "blue" ? "Blue" : "Red");

/** L'illustration du champion (image du jeu), sinon un carré avec son initiale ; le niveau en coin. */
export function ChampionCarre({
  championId,
  nom,
  image,
  niveau,
  side,
}: {
  championId: string | null;
  nom?: string;
  image?: string;
  niveau?: number | null;
  side: Side;
}) {
  return (
    <span className={cn("relative flex size-10 shrink-0 items-center justify-center rounded-md border-2 bg-muted text-sm font-semibold", sideBorderClass(side))}>
      {image ? <img src={image} alt="" className="size-full rounded-sm object-cover" /> : <span aria-hidden>{(nom ?? championId ?? "?").charAt(0)}</span>}
      {niveau != null && (
        <span
          data-slot="niveau"
          className="absolute -right-1 -bottom-1 rounded bg-background px-1 font-mono text-[10px] leading-4 tabular-nums"
        >
          {niveau}
        </span>
      )}
    </span>
  );
}

export interface ColonneDuTableau {
  titre: string;
  Icone: IconeDeMesure;
}

/**
 * Le tableau d'une équipe : la colonne Joueur (champion, prénom, poste) puis les colonnes de l'onglet.
 * <code>ligne</code> fournit pour chaque joueur ses cellules, dans l'ordre des colonnes.
 */
export function TableauEquipe({
  team,
  side,
  resume,
  colonnes,
  players,
  ligne,
}: {
  team: string;
  side: Side;
  /** Le résumé de l'équipe, à droite de son titre. */
  resume: ReactNode;
  colonnes: ColonneDuTableau[];
  players: Participant[];
  ligne: (p: Participant) => ReactNode[];
}) {
  const champions = useChampions();
  const catalogue = champions.data ?? [];
  const label = `Équipe ${team} · ${sideName(side)} side`;

  return (
    <section>
      <header className="flex items-baseline justify-between gap-3 pb-1">
        <h3 className="titre flex items-center gap-2.5 text-3xl">
          <span aria-hidden className={cn("h-6 w-2 -skew-x-[7deg]", side === "red" ? "bg-rouge" : "bg-bleu")} />
          {label}
        </h3>
        <span className="text-right text-sm text-doux">{resume}</span>
      </header>
      <table aria-label={label} className="w-full table-fixed text-sm">
        <thead className="text-[11px] leading-tight text-doux sm:text-xs">
          <tr className="align-bottom">
            <th scope="col" className="w-[21%] pb-2 text-left font-medium sm:w-[30%]">
              Joueur
            </th>
            {colonnes.map(({ titre, Icone }) => (
              <th key={titre} scope="col" className="pb-2 pl-2 text-left font-medium [overflow-wrap:anywhere] sm:pl-4">
                <Icone aria-hidden className="mb-1 size-4" />
                {titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="cascade">
          {players.map((p) => {
            const champion = catalogue.find((c) => c.id === p.championId);
            return (
              <tr key={p.playerId} aria-label={p.prenom} className="border-t border-trait">
                <td className="py-2.5">
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <ChampionCarre championId={p.championId} nom={champion?.name} image={champion?.imageUrl} niveau={p.stats?.champLevel} side={side} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.prenom}</p>
                      <p className="hidden truncate text-xs text-doux sm:block">
                        {[champion?.name ?? p.championId, posteLabel(p.stats?.position)].filter(Boolean).join(" · ") || "Champion inconnu"}
                      </p>
                    </div>
                  </div>
                </td>
                {ligne(p).map((cellule, i) => (
                  <td key={colonnes[i]!.titre} className="pl-2 sm:pl-4">
                    {cellule}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

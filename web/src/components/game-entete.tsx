import { Link, useNavigate } from "@tanstack/react-router";
import type { Schemas } from "@/api/client";
import { Affiche, type EquipeDeSerie } from "@/components/affiche";
import { BadgeDeTitre } from "@/components/icones-de-jeu/badge-de-titre";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { BoutonModifierLaGame } from "@/components/modifier-game/bouton-modifier-la-game";
import { dateHeureLabel, dateLabel } from "@/lib/dates";
import { dureeLabel, roleJoue, sommeConnue, trierParRole } from "@/lib/game";
import { gameWinner } from "@/lib/history";

type Recap = Schemas["GameRecapResponse"];
type Participant = Schemas["GameHistoryParticipantDto"];

/** Le total de kills d'une équipe, somme de ses joueurs ; null dès qu'un joueur n'a pas ses stats. */
function killsDeLEquipe(joueurs: Participant[]): number | null {
  const kills = joueurs.map((p) => p.stats?.kills);
  return kills.some((k) => k == null) ? null : sommeConnue(kills);
}

/** L'en-tête d'une game : l'affiche des deux équipes et leurs kills, puis la Série, la date et la correction. */
export function EnteteDeGame({ game }: { game: Recap }) {
  const navigate = useNavigate();
  const winner = gameWinner(game);
  const mvp = [...game.teamA, ...game.teamB].find((p) => p.badge === "MeilleurePerf");
  const kills = [killsDeLEquipe(game.teamA), killsDeLEquipe(game.teamB)] as const;
  const duree = game.match?.durationSeconds != null ? dureeLabel(game.match.durationSeconds) : null;
  const lames = (joueurs: Participant[]) =>
    trierParRole(joueurs).map((p) => {
      const role = roleJoue(p);
      return {
        playerId: p.playerId,
        prenom: p.prenom,
        champion: p.championId,
        dessus: p === mvp ? <BadgeDeTitre titre="MVP" className="self-start" /> : undefined,
        sous: role && <IconeRole role={role} className="size-4" />,
      };
    });

  return (
    <section aria-label="En-tête de la game">
      <Affiche
        equipes={{ A: lames(game.teamA), B: lames(game.teamB) }}
        score={kills[0] != null && kills[1] != null ? [kills[0], kills[1]] : null}
        nomDuScore="Kills"
        legende={
          winner ? (
            <>
              L'équipe {winner} gagne
              {duree && (
                <>
                  <br />
                  en {duree}
                </>
              )}
            </>
          ) : (
            "En cours"
          )
        }
        bleu={game.teamASide === "red" ? "B" : "A"}
        gagnant={winner as EquipeDeSerie | null}
        mvp={mvp?.playerId}
      />
      <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-3 px-3 pt-5 sm:px-6">
        <div>
          <p className="text-doux">
            {game.seriesId != null && (
              <>
                <Link to="/series/$seriesId" params={{ seriesId: String(game.seriesId) }} className="underline underline-offset-4 hover:text-white">
                  Série BO{game.bestOf}
                </Link>
                , {game.teamAWins} – {game.teamBWins},{" "}
              </>
            )}
            {dateHeureLabel(game.playedAt)}
          </p>
          <h1 className="titre text-5xl">{game.seriesId == null ? `Game #${game.id}` : `Game ${game.gameNumber}`}</h1>
          {game.modifieeParAdminLe && <p className="text-doux">modifiée par un admin le {dateLabel(game.modifieeParAdminLe)}</p>}
        </div>
        <BoutonModifierLaGame gameId={game.id} onSupprimee={() => void navigate({ to: "/historique" })} />
      </div>
    </section>
  );
}

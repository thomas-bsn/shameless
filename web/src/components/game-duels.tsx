import { Link } from "@tanstack/react-router";
import type { Schemas } from "@/api/client";
import { AnneauDeNote } from "@/components/icones-de-jeu/anneau-de-note";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { roleJoue, statLabel } from "@/lib/game";
import { cn } from "@/lib/utils";

type Participant = Schemas["GameHistoryParticipantDto"];
const ROLES = ["Top", "Jungle", "Mid", "Adc", "Support"] as const;

/** L'onglet Face à face : les deux joueurs de chaque rôle, la meilleure note en avant. */
export function OngletDuels({ game }: { game: Schemas["GameRecapResponse"] }) {
  const duels = ROLES.flatMap((role) => {
    const a = game.teamA.find((p) => roleJoue(p) === role);
    const b = game.teamB.find((p) => roleJoue(p) === role);
    return a && b ? [{ role, a, b }] : [];
  });
  if (duels.length === 0) return <p className="text-doux">Les rôles de cette game ne sont pas connus : pas de face à face.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {duels.map(({ role, a, b }) => (
        <li key={role} aria-label={`${a.prenom} contre ${b.prenom}`} className="flex items-center gap-2 rounded-lg bg-plan p-3 sm:gap-3">
          <Duelliste joueur={a} face={b} />
          <IconeRole role={role} className="size-6" />
          <Duelliste joueur={b} face={a} droite />
        </li>
      ))}
    </ul>
  );
}

function Duelliste({ joueur, face, droite = false }: { joueur: Participant; face: Participant; droite?: boolean }) {
  const note = joueur.performance?.note;
  const battu = note != null && face.performance != null && note < face.performance.note;
  return (
    <span className={cn("flex min-w-0 flex-1 items-center gap-2 sm:gap-3", droite && "flex-row-reverse text-right")}>
      <IconeChampion championId={joueur.championId} className="size-11 rounded-md sm:size-14" />
      <span className="min-w-0 flex-1">
        <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.playerId) }} className="titre block truncate text-2xl hover:underline">
          {joueur.prenom}
        </Link>
        <span className="chiffre text-sm text-doux">
          {[joueur.stats?.kills, joueur.stats?.deaths, joueur.stats?.assists].map((n) => statLabel(n ?? null)).join("/")}
        </span>
      </span>
      {note != null && <AnneauDeNote note={note} className={cn("size-11", battu && "opacity-40")} />}
    </span>
  );
}

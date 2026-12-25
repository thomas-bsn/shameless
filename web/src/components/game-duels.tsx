import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Schemas } from "@/api/client";
import { Affrontement, Compteur } from "@/components/affrontement";
import type { Side } from "@/components/game-equipe-table";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { ICONES_DE_MESURE } from "@/components/icones-de-jeu/icones-de-mesure";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { useChampions } from "@/lib/draft-champions-queries";
import { departager } from "@/lib/duels";
import { posteLabel, roleJoue } from "@/lib/game";
import { cn } from "@/lib/utils";

type Participant = Schemas["GameHistoryParticipantDto"];
const ROLES = ["Top", "Jungle", "Mid", "Adc", "Support"] as const;

/** Vrai quand la note du joueur est sous celle d'en face ; sans les deux notes, personne n'est battu. */
const battu = (moi: Participant, lui: Participant) =>
  moi.performance != null && lui.performance != null && moi.performance.note < lui.performance.note;

/** L'onglet Face à face : un rôle à la fois, les deux joueurs l'un contre l'autre et ce qui les départage. */
export function OngletDuels({ game }: { game: Schemas["GameRecapResponse"] }) {
  const [choisi, choisir] = useState<string | null>(null);
  const duels = ROLES.flatMap((role) => {
    const a = game.teamA.find((p) => roleJoue(p) === role);
    const b = game.teamB.find((p) => roleJoue(p) === role);
    return a && b ? [{ role, a, b }] : [];
  });
  const duel = duels.find((d) => d.role === choisi) ?? duels[0];
  if (!duel) return <p className="text-doux">Les rôles de cette game ne sont pas connus : pas de face à face.</p>;

  const { role, a, b } = duel;
  const sideA: Side = game.teamASide === "red" ? "red" : "blue";
  const sideB: Side = sideA === "red" ? "blue" : "red";
  const { mesures, gagneesParA, gagneesParB } = departager(a.stats, b.stats);

  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label="Rôle" className="grid auto-cols-fr grid-flow-col gap-1">
        {duels.map((d) => (
          <button
            key={d.role}
            type="button"
            aria-pressed={d === duel}
            aria-label={`${posteLabel(d.role)} : ${d.a.prenom} contre ${d.b.prenom}`}
            onClick={() => choisir(d.role)}
            className="group flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg py-2 transition-colors hover:bg-plan aria-pressed:bg-plan2 sm:flex-row sm:gap-3"
          >
            <IconeChampion championId={d.a.championId} className={cn("hidden size-9 sm:block", battu(d.a, d.b) && "opacity-35 grayscale")} />
            <IconeRole role={d.role} decoratif className="size-7 opacity-60 transition-opacity group-hover:opacity-100 group-aria-pressed:opacity-100" />
            <IconeChampion championId={d.b.championId} className={cn("hidden size-9 sm:block", battu(d.b, d.a) && "opacity-35 grayscale")} />
            <span className="flex gap-1 sm:hidden">
              <IconeChampion championId={d.a.championId} className={cn("size-6", battu(d.a, d.b) && "opacity-35 grayscale")} />
              <IconeChampion championId={d.b.championId} className={cn("size-6", battu(d.b, d.a) && "opacity-35 grayscale")} />
            </span>
          </button>
        ))}
      </div>

      <section aria-label={`${a.prenom} contre ${b.prenom}`} className="flex flex-col gap-6">
        <div className="duel scene">
          <Duelliste key={a.playerId} joueur={a} side={sideA} perdu={battu(a, b)} />
          <div className="duel-centre">
            <IconeRole role={role} className="size-8 sm:size-10" />
            {mesures.length > 0 && (
              <p key={role} aria-label={`Mesures gagnées : ${gagneesParA} contre ${gagneesParB}`} className="tampon text-center [animation-delay:0.6s]">
                <span className="titre block text-4xl sm:text-6xl">
                  <span className={cn(gagneesParA < gagneesParB && "text-doux")}>{gagneesParA}</span> – <span className={cn(gagneesParB < gagneesParA && "text-doux")}>{gagneesParB}</span>
                </span>
                <span className="mt-1 block text-xs text-zinc-300">mesures</span>
              </p>
            )}
          </div>
          <Duelliste key={b.playerId} joueur={b} side={sideB} perdu={battu(b, a)} droite />
        </div>
        {mesures.length === 0 ? (
          <p className="text-doux">Pas de stats pour départager ces deux joueurs.</p>
        ) : (
          <div className="cascade flex flex-col gap-5">
            {mesures.map((m) => (
              <Affrontement
                key={m.id}
                nom={m.nom}
                Icone={ICONES_DE_MESURE[m.id]}
                gauche={{ side: sideA, ...m.a }}
                droite={{ side: sideB, ...m.b }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Une moitié du duel : l'illustration du champion, le nom et la note. Celui qui perd s'éteint après l'impact. */
function Duelliste({ joueur, side, perdu, droite = false }: { joueur: Participant; side: Side; perdu: boolean; droite?: boolean }) {
  const champion = useChampions().data?.find((c) => c.id === joueur.championId);
  const note = joueur.performance?.note;
  return (
    <div data-perdu={perdu || undefined} className={cn("duel-cote", droite && "droite", side === "red" && "cote-rouge")}>
      <div className="duel-image">
        <PortraitJoueur large playerId={joueur.playerId} prenom={joueur.prenom} champion={joueur.championId} className="object-[50%_20%]" />
      </div>
      <div className="duel-texte">
        {note != null && (
          <p aria-label={`Note ${Math.round(note)} sur 100`} className="titre text-6xl sm:text-8xl">
            <Compteur valeur={note} attente={250} />
          </p>
        )}
        <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.playerId) }} className="titre block max-w-full truncate text-2xl hover:underline sm:text-4xl">
          {joueur.prenom}
        </Link>
        <span className="max-w-full truncate text-sm text-zinc-300">{champion?.name ?? joueur.championId}</span>
      </div>
    </div>
  );
}

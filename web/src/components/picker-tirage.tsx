import { useState } from "react";
import type { Schemas } from "@/api/client";
import { type Role, IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { CarteDeJoueur } from "@/components/team-card";
import { Button } from "@/components/ui/button";

type Picker = Schemas["PickerResponse"];
type Participant = Schemas["GameParticipantDto"];

const ROLES: Role[] = ["Top", "Jungle", "Mid", "Adc", "Support"];
/** Combien de cartes et d'icônes défilent : les mêmes nombres que `--n` dans index.css. */
const CARTES = 12;
const ICONES = 14;

/** Les cinq d'une Équipe du plus petit cost au plus gros : les gros noms tombent en dernier. */
const dansLOrdreDuTirage = (equipe: Participant[]) => [...equipe].sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0));

/**
 * Le tirage de la Roulette, déjà décidé par l'API : chaque place fait défiler des joueurs, ralentit et se pose sur le
 * bon. L'Équipe A défile vers le bas, l'Équipe B vers le haut. « Passer l'animation » montre le résultat.
 */
export function Tirage({ picker, onFin }: { picker: Picker; onFin: () => void }) {
  const [poses, setPoses] = useState<string[]>([]);
  const poser = (cle: string) => {
    const suite = [...poses, cle];
    setPoses(suite);
    if (suite.length === picker.players.length) setTimeout(onFin, 500);
  };

  return (
    <section aria-label="Tirage en cours" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="titre text-6xl">Ça tourne</h1>
        <Button variant="ghost" onClick={onFin}>
          Passer l'animation
        </Button>
      </div>
      <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
        {([picker.teamA, picker.teamB] as const).map((equipe, k) => (
          <div key={k} className="flex flex-col gap-2">
            <h2 className="titre text-4xl">Équipe {k ? "B" : "A"}</h2>
            <ul className="grid grid-cols-5 gap-1.5">
              {dansLOrdreDuTirage(equipe).map((joueur, i) => {
                const cle = `${k}-${joueur.playerId}`;
                return (
                  <li key={cle} data-rang={i * 2 + k} className="relative aspect-[5/9]">
                    {poses.includes(cle) ? (
                      <span className="posee block size-full">
                        <CarteDeJoueur joueur={joueur} />
                        <span className="eclair rounded-lg" />
                      </span>
                    ) : (
                      <Rouleau joueur={joueur} autres={picker.players} rang={i * 2 + k} onArret={() => poser(cle)} />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Rouleau({ joueur, autres, rang, onArret }: { joueur: Participant; autres: Participant[]; rang: number; onArret: () => void }) {
  const versBas = rang % 2 === 0;
  const passants = autres.filter((p) => p.playerId !== joueur.playerId);
  const bande = [...Array.from({ length: CARTES }, (_, i) => passants[(i + rang) % passants.length]!), joueur];
  if (versBas) bande.reverse();
  return (
    <span aria-hidden className="defilement block size-full overflow-hidden rounded-lg bg-[#000]">
      <span className={versBas ? "rouleau vers-bas block" : "rouleau block"} onAnimationEnd={onArret}>
        {bande.map((p, i) => (
          <span key={i} className="carte-qui-defile">
            <PortraitJoueur playerId={p.playerId} prenom={p.prenom} />
          </span>
        ))}
      </span>
    </span>
  );
}

/** Le rôle tiré au sort, sur la carte du joueur : les icônes ralentissent, la bonne s'allume, puis rejoint sa place. */
export function TirageDeRole({ role, rang, onFin }: { role: Role; rang: number; onFin: () => void }) {
  const [phase, setPhase] = useState<"tourne" | "allume" | "range">("tourne");
  const allumer = () => {
    setPhase("allume");
    setTimeout(() => setPhase("range"), 420);
    setTimeout(onFin, 900);
  };
  return (
    <span aria-hidden data-rang={rang} className={`tirage-role ${phase}`}>
      <span className="voile" />
      {phase === "tourne" ? (
        <span className="defile">
          <span className="roles" onAnimationEnd={allumer}>
            {Array.from({ length: ICONES }, (_, i) => ROLES[(i * 2 + rang) % 5]!)
              .concat(role)
              .map((r, i) => (
                <IconeRole key={i} role={r} className="size-auto" />
              ))}
          </span>
        </span>
      ) : (
        <>
          <span className="onde" />
          <IconeRole role={role} className="elu size-auto" />
        </>
      )}
    </span>
  );
}

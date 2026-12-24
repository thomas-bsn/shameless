import { $api, type Schemas } from "@/api/client";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { GROSSE_MERDE } from "@/components/grosse-merde";
import { cn } from "@/lib/utils";

type Pronostic = Schemas["PronosticEvalue"];

/** Le nom affiché d'un Spectateur : son nom Discord, sinon la fin de son ID Discord. */
const nomDe = (p: Pronostic) => p.pronostiqueurNom ?? `Spectateur ${p.pronostiqueurDiscordId.slice(-4)}`;

/**
 * Les pronostics des Spectateurs sur une Game, déposés dans Discord avant son lancement : chaque choix
 * est juste, raté ou en attente de son résultat. Ni points ni classement : listés par nom.
 */
export function PronosticsDeLaGame({ gameId }: { gameId: number }) {
  const pronostics = $api.useQuery("get", "/games/{id}/pronostics", { params: { path: { id: gameId } } });

  return (
    <section aria-labelledby="pronostics-titre" className="flex flex-col gap-3">
      <h2 id="pronostics-titre" className="titre text-3xl">
        Pronostics
      </h2>
      {pronostics.isPending ? (
        <LoadingRows />
      ) : pronostics.isError ? (
        <ErrorAlert error={pronostics.error} />
      ) : pronostics.data.pronostics.length === 0 ? (
        <p className="text-doux">Aucun pronostic pour cette Game.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {pronostics.data.pronostics.map((p) => (
            <li key={p.pronostiqueurDiscordId}>
              <div role="group" aria-label={`Pronostic de ${nomDe(p)}`}>
                <h3 className="font-semibold">{nomDe(p)}</h3>
                <ul className="flex flex-col gap-1">
                  {p.equipeGagnante && (
                    <Choix label={`Vainqueur : Équipe ${p.equipeGagnante.equipe}`} correct={p.equipeGagnante.correct} />
                  )}
                  {p.dofd && <Choix label={`${GROSSE_MERDE} : ${p.dofd.prenom}`} correct={p.dofd.correct} />}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Choix({ label, correct }: { label: string; correct: boolean | null }) {
  return (
    <li className="flex items-baseline justify-between gap-2 text-zinc-300">
      <span>{label}</span>
      <span className={cn("shrink-0", correct === null ? "text-doux" : correct ? "text-vert" : "text-rouge")}>
        {correct === null ? "En attente" : correct ? "Juste" : "Raté"}
      </span>
    </li>
  );
}

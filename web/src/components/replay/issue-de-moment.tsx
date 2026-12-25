import { Compteur } from "@/components/replay/equipe-vive";
import { type Lecteur, useInstant } from "@/lib/lecteur-de-replay";
import { killsDuCote, type Moment } from "@/lib/replay";
import { cn } from "@/lib/utils";

/** Comment un moment finit : « 3 à 1 pour les bleus ». */
const issue = ({ kills, side }: Moment) => {
  if (kills.blue + kills.red === 0) return side === "blue" ? "pour les bleus" : side === "red" ? "pour les rouges" : "";
  if (!side || kills.blue === kills.red) return `${kills.blue} kills partout`;
  const camp = side === "blue" ? "les bleus" : "les rouges";
  const [pour, contre] = side === "blue" ? [kills.blue, kills.red] : [kills.red, kills.blue];
  // On peut prendre l'objectif en perdant plus de joueurs.
  return pour > contre ? `${pour} à ${contre} pour ${camp}` : `pour ${camp}`;
};

export const texteDuCote = (side: string | null | undefined) => (side === "blue" ? "text-bleu" : side === "red" ? "text-rouge" : "text-doux");

/** Le score de l'action à l'instant lu, puis son issue une fois finie : rien n'est annoncé avant d'arriver. */
export function IssueEnDirect({ moment, lecteur }: { moment: Moment; lecteur: Lecteur }) {
  const bleus = useInstant(lecteur, ({ t }) => killsDuCote(moment.evenements, "blue", t));
  const rouges = useInstant(lecteur, ({ t }) => killsDuCote(moment.evenements, "red", t));
  const finie = useInstant(lecteur, ({ t }) => t >= moment.a);
  if (finie) return <span key="issue" className={cn("surgit inline-block", texteDuCote(moment.side))}>{issue(moment)}</span>;
  if (bleus + rouges === 0) return <span aria-hidden>&nbsp;</span>;
  return (
    <span>
      <span className="sr-only">Kills de l'action, bleus puis rouges : </span>
      <Compteur valeur={bleus} className="text-bleu" /> <span className="text-doux">à</span> <Compteur valeur={rouges} className="text-rouge" />
    </span>
  );
}

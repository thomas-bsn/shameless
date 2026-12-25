import { CheckIcon, SendIcon } from "lucide-react";
import type { Schemas } from "@/api/client";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Pourquoi le lien est à envoyer à la main. « autre » vaut aussi quand l'envoi des liens est coupé dans le bot. */
const raisons: Record<string, (capitaine: string) => string> = {
  compte_non_lie: (capitaine) => `${capitaine} n'a pas lié son compte Discord.`,
  dm_ferme: (capitaine) => `${capitaine} n'accepte pas les messages privés.`,
  bot_injoignable: () => "le bot est injoignable ou en erreur.",
  aucun_bot: () => "cette Série n'est pas reliée au bot.",
  lien_renouvele: () => "le lien ou le Capitaine a changé.",
  autre: () => "le bot ne l'a pas envoyé.",
};

const discrets: Record<string, (capitaine: string) => string> = {
  en_cours: () => "Le bot envoie le lien…",
  envoye: (capitaine) => `Envoyé en DM à ${capitaine}`,
  sans_capitaine: () => "Pas encore de Capitaine à qui l'envoyer.",
};

/**
 * Où en est le DM du Lien capitaine (ADR 0017) : discret quand le bot s'en charge, bien visible quand
 * l'organisateur doit envoyer le lien. Un Capitaine qui a rejoint a déjà son lien : plus rien à demander.
 */
export function EtatDuDm({ equipe, dm, rejoint }: { equipe: "A" | "B"; dm: Schemas["DmResponse"]; rejoint: boolean }) {
  if (rejoint && dm.etat !== "envoye") return null;
  const label = `DM du Capitaine de l'Équipe ${equipe}`;
  const capitaine = dm.capitaine ?? "ce joueur";

  const discret = discrets[dm.etat];
  if (discret)
    return (
      <p role="status" aria-label={label} className="flex items-center gap-1.5 text-sm text-doux">
        {dm.etat === "envoye" && <CheckIcon aria-hidden className="size-4 text-vert" />}
        {discret(capitaine)}
      </p>
    );

  return (
    <Alert aria-label={label} className="bg-or text-black">
      <SendIcon aria-hidden />
      <AlertDescription className="block text-black">
        <strong>À toi de l'envoyer</strong> : {(raisons[dm.etat] ?? raisons.autre)(capitaine)}
      </AlertDescription>
    </Alert>
  );
}

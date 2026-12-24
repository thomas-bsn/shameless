import { createFileRoute, redirect } from "@tanstack/react-router";
import { AccueilVisiteur } from "@/components/accueil-visiteur";
import { sessionQuery } from "@/lib/session";

/** L'accueil : « Ce soir » pour un Utilisateur connecté, la porte d'entrée pour un visiteur. */
export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(sessionQuery)) throw redirect({ to: "/soiree", replace: true });
  },
  component: () => <AccueilVisiteur retour="/soiree" />,
});

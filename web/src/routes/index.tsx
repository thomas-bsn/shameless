import { createFileRoute, redirect } from "@tanstack/react-router";
import { AccueilVisiteur } from "@/components/accueil-visiteur";
import { instanceQuery } from "@/lib/instance";
import { sessionQuery } from "@/lib/session";

/** L'accueil : « Ce soir » pour qui peut lire le site, la porte d'entrée pour un visiteur d'un site privé. */
export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const ouvert = (await context.queryClient.ensureQueryData(sessionQuery)) || (await context.queryClient.ensureQueryData(instanceQuery)).sitePublic;
    if (ouvert) throw redirect({ to: "/soiree", replace: true });
  },
  component: () => <AccueilVisiteur retour="/soiree" />,
});

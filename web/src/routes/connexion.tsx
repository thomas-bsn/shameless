import { createFileRoute, redirect } from "@tanstack/react-router";
import { AccueilVisiteur } from "@/components/accueil-visiteur";
import { isLocalPath, sessionQuery } from "@/lib/session";

export const Route = createFileRoute("/connexion")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search.redirect === "string" ? { redirect: search.redirect } : {},
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery);
    // Seul un chemin local est suivi : pas de redirection vers un autre site.
    if (user) throw redirect({ href: search.redirect && isLocalPath(search.redirect) ? search.redirect : "/" });
  },
  component: Connexion,
});

function Connexion() {
  const { redirect: returnTo } = Route.useSearch();
  return <AccueilVisiteur retour={returnTo ?? "/soiree"} />;
}

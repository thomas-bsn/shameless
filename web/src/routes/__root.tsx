import { type QueryClient, useQuery } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { AppShell, MinimalShell } from "@/components/app-shell";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { reglerNoel } from "@/lib/images-de-champion";
import { instanceQuery } from "@/lib/instance";
import { pageParLien } from "@/lib/liens";
import { useTheme } from "@/lib/theme";

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: () => (
    <Page className="flex flex-col items-start gap-5">
      <h1 className="titre text-6xl">Cette page n'existe pas.</h1>
      <Button asChild>
        <Link to="/">Retour à l'accueil</Link>
      </Button>
    </Page>
  ),
});

function RootLayout() {
  // Le thème s'applique à toutes les pages, y compris celles ouvertes par un lien d'accès.
  useTheme();
  // Les pages ouvertes par un lien d'accès (ADR 0010) n'ont ni session ni sidebar.
  const parLien = useRouterState({ select: (state) => pageParLien(state.location.pathname) });
  // Une relecture garde la réponse d'avant : la page ouverte ne se vide pas.
  const instance = useQuery({ ...instanceQuery, placeholderData: (avant) => avant });
  // Les pages ouvertes par un lien, dont la draft des champions, restent sans décor.
  const noel = !parLien && instance.data?.themeNoel === true;
  reglerNoel(noel);
  const Shell = parLien ? MinimalShell : AppShell;

  if (instance.isPending) return null;
  return (
    <Shell key={String(noel)}>
      <Outlet />
    </Shell>
  );
}

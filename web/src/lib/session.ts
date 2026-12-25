import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { fetchClient } from "@/api/client";

/** Chemin local uniquement, comme l'exige l'API (ReturnUrlPolicy). */
export const isLocalPath = (path: string) => path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");

/** Lance le login Discord de l'API ; elle redirige ensuite vers `returnTo`. */
export function loginUrl(returnTo: string): string {
  const returnUrl = isLocalPath(returnTo) ? returnTo : "/";
  return `/api/auth/discord/login?returnUrl=${encodeURIComponent(returnUrl)}`;
}

/** L'utilisateur connecté, ou null sans session. */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const { data, error, response } = await fetchClient.GET("/auth/me");
    if (response.status === 401) return null;
    if (error) throw error;
    return data;
  },
  staleTime: 5 * 60_000,
});

/** Pour le `beforeLoad` d'une page qui agit : elle demande une session, même quand le site est public. */
export async function exigerSession({ context, location }: { context: { queryClient: QueryClient }; location: { href: string } }) {
  const user = await context.queryClient.ensureQueryData(sessionQuery);
  if (!user) throw redirect({ to: "/connexion", search: { redirect: location.href } });
  return { user };
}

/** Un visiteur lit le site public, mais ne voit pas les boutons qui agissent. */
export const useConnecte = () => !!useQuery(sessionQuery).data;

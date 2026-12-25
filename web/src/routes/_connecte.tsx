import { createFileRoute, Outlet } from "@tanstack/react-router";
import { instanceQuery } from "@/lib/instance";
import { exigerSession, sessionQuery } from "@/lib/session";

/** Les pages du site : ouvertes à tous quand il est public (ADR 0027), sinon à une session. Celles qui agissent l'exigent toujours. */
export const Route = createFileRoute("/_connecte")({
  beforeLoad: async ({ context, location }) => {
    if (await context.queryClient.ensureQueryData(sessionQuery)) return;
    if (!(await context.queryClient.ensureQueryData(instanceQuery)).sitePublic) await exigerSession({ context, location });
  },
  component: Outlet,
});

import { createFileRoute, redirect } from "@tanstack/react-router";

/** L'ancienne page des classements : ses vues sont dans Joueurs, les liens déjà partagés y mènent. */
export const Route = createFileRoute("/_connecte/classements")({
  validateSearch: (search: Record<string, unknown>): { vue?: "soloq" | "dofd" } =>
    search.vue === "soloq" || search.vue === "dofd" ? { vue: search.vue } : {},
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/joueurs", search: search.vue ? { vue: search.vue === "dofd" ? "honte" : "soloq" } : {}, replace: true });
  },
});

import { createFileRoute, redirect } from "@tanstack/react-router";

/** L'ancienne adresse du Hall de la Honte, devenu une vue de Joueurs. */
export const Route = createFileRoute("/_connecte/hall-de-la-honte")({
  beforeLoad: () => {
    throw redirect({ to: "/joueurs", search: { vue: "honte" }, replace: true });
  },
});

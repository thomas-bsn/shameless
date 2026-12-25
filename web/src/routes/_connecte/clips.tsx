import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ClapperboardIcon } from "lucide-react";
import { CinemaDeClips } from "@/components/cinema-de-clips";
import { ClipsTous, FilDeClips } from "@/components/fil-de-clips";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exigerSession } from "@/lib/session";

type Vue = "soiree" | "tous";

/** Les Clips en plein écran par date ; « Gérer » mène au fil par soirée, avec ceux à rattacher (ADR 0014), et à la liste filtrable. */
export const Route = createFileRoute("/_connecte/clips")({
  validateSearch: (search: Record<string, unknown>): { vue?: Vue; jour?: string; clip?: number } =>
    search.vue === "tous" || search.vue === "soiree"
      ? { vue: search.vue }
      : typeof search.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(search.jour)
        ? { jour: search.jour }
        : Number.isInteger(search.clip)
          ? { clip: search.clip as number }
          : {},
  // Gérer les clips, c'est agir.
  beforeLoad: async ({ search, context, location }) => {
    if (search.vue) await exigerSession({ context, location });
  },
  component: Clips,
});

function Clips() {
  const { vue, jour, clip } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  if (!vue) return <CinemaDeClips jour={jour} clip={clip} onJour={(suivant) => void navigate({ search: { jour: suivant }, replace: true })} />;
  return (
    <Page>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="titre text-6xl">Gérer les clips</h1>
        <Button asChild variant="outline">
          <Link to="/clips">
            <ClapperboardIcon />
            Regarder
          </Link>
        </Button>
      </div>
      <Tabs value={vue} onValueChange={(valeur) => navigate({ search: { vue: valeur as Vue } })} className="mb-5">
        <TabsList>
          <TabsTrigger value="soiree">Par soirée</TabsTrigger>
          <TabsTrigger value="tous">Tous</TabsTrigger>
        </TabsList>
      </Tabs>
      {vue === "tous" ? <ClipsTous /> : <FilDeClips />}
    </Page>
  );
}

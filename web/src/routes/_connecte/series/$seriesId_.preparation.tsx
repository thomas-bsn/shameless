import { createFileRoute, Link } from "@tanstack/react-router";
import { SlidersHorizontalIcon } from "lucide-react";
import { $api } from "@/api/client";
import { PreparationDeSerie } from "@/components/preparation-de-serie";
import { Page } from "@/components/page";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { ReperesDeSoiree } from "@/components/reperes-de-soiree";
import { Button } from "@/components/ui/button";
import { exigerSession } from "@/lib/session";

export const Route = createFileRoute("/_connecte/series/$seriesId_/preparation")({
  beforeLoad: exigerSession,
  component: PreparationPage,
});

function PreparationPage() {
  const { seriesId } = Route.useParams();
  const id = Number(seriesId);
  const series = $api.useQuery("get", "/series/{id}", { params: { path: { id } } });

  return (
    <>
      <ReperesDeSoiree
        actuel="capitaines"
        action={
          <Button asChild variant="ghost">
            <Link to="/series/$seriesId/organisateur" params={{ seriesId }}>
              <SlidersHorizontalIcon />
              Piloter la série
            </Link>
          </Button>
        }
      />
      {series.isPending ? (
        <Page><LoadingRows /></Page>
      ) : series.isError ? (
        <Page><ErrorAlert error={series.error} /></Page>
      ) : (
        <PreparationDeSerie series={series.data} />
      )}
    </>
  );
}

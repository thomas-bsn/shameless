import { useQueryClient } from "@tanstack/react-query";
import { DownloadIcon, MonitorIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Confirmer } from "@/components/confirmer";
import { CopyField } from "@/components/copy-field";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { LIEN_DU_COMPANION } from "@/lib/liens";

/**
 * Le code Companion de la Série : l'organisateur le copie pour le saisir dans le Companion, ou le
 * renouvelle (l'ancien est alors refusé).
 */
export function CodeCompanionPanel({ seriesId, cache = false }: { seriesId: number; cache?: boolean }) {
  const [demande, setDemande] = useState(false);
  const queryClient = useQueryClient();
  const params = { params: { path: { id: seriesId } } };
  const code = $api.useQuery("get", "/series/{id}/code-companion", params);
  const renouveler = $api.useMutation("post", "/series/{id}/code-companion/renouveler", {
    onSuccess: (data: Schemas["CodeCompanionResponse"]) =>
      queryClient.setQueryData(["get", "/series/{id}/code-companion", params], data),
  });

  return (
    <section aria-labelledby="code-companion" className="flex flex-col gap-4 rounded-xl bg-plan p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-13 items-center justify-center rounded-lg bg-plan2">
          <MonitorIcon aria-hidden className="size-7" />
        </span>
        <div className="min-w-48 flex-1">
          <h3 id="code-companion" className="titre text-3xl">
            Companion
          </h3>
          <p className="mt-1 text-sm text-doux">À entrer dans le Companion d'un seul joueur, les stats suivent.</p>
        </div>
        <Button asChild variant="ghost" title="Windows seulement">
          <a href={LIEN_DU_COMPANION}>
            <DownloadIcon />
            Télécharger le Companion (Windows)
          </a>
        </Button>
      </div>
      {code.isPending ? (
        <LoadingRows />
      ) : code.isError ? (
        <ErrorAlert error={code.error} />
      ) : (
        <CopyField id="code-companion-valeur" label="Code Companion" value={code.data.code} cache={cache}>
          <Button variant="ghost" title="Renouveler, l'ancien ne marchera plus" disabled={renouveler.isPending} onClick={() => setDemande(true)}>
            <RefreshCwIcon />
            Renouveler
          </Button>
        </CopyField>
      )}
      <CopyField id="instance-adresse" label="Adresse de l'Instance" value={window.location.origin} />
      {renouveler.isError && <ErrorAlert error={renouveler.error} />}
      {demande && (
        <Confirmer
          titre="Renouveler ?"
          texte="Code Companion : l'ancien ne marchera plus."
          bouton="Renouveler"
          onNon={() => setDemande(false)}
          onOui={() => {
            setDemande(false);
            renouveler.mutate(params);
          }}
        />
      )}
    </section>
  );
}

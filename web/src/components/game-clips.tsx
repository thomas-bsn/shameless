import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ClipVideo } from "@/components/clip-video";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { RattacherClip, RetirerClip } from "@/components/rattachement-de-clip";
import { Button } from "@/components/ui/button";
import { dateHeureLabel } from "@/lib/dates";
import { useConnecte } from "@/lib/session";

/** Les Clips rattachés à une Game, lisibles sur place (ADR 0014). */
export function GameClips({ gameId }: { gameId: number }) {
  const clips = $api.useQuery("get", "/games/{gameId}/clips", { params: { path: { gameId } } });

  return (
    <section aria-labelledby="clips-de-la-game" className="flex flex-col gap-3">
      <h2 id="clips-de-la-game" className="titre text-3xl">
        Clips
      </h2>
        {clips.isPending ? (
          <LoadingRows />
        ) : clips.isError ? (
          <ErrorAlert error={clips.error} />
        ) : clips.data.length === 0 ? (
          <p className="text-doux">Aucun clip pour cette Game : ceux de #clips y apparaissent.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {clips.data.map((clip) => (
              <li key={clip.id}>
                <Clip clip={clip} />
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

function Clip({ clip }: { clip: Schemas["ClipResponse"] }) {
  const [corriger, setCorriger] = useState(false);
  const connecte = useConnecte();

  return (
    <figure aria-label={clip.nomFichier} className="flex flex-col gap-2">
      <ClipVideo clipId={clip.id} />
      <figcaption className="text-sm text-doux">
        {clip.auteurNom} · {dateHeureLabel(clip.publieLe)}
        {clip.rattachement === "manuel" && " · rattaché à la main"}
      </figcaption>
      {connecte && (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" aria-expanded={corriger} onClick={() => setCorriger((c) => !c)}>
            Corriger la Game
          </Button>
          <RetirerClip clip={clip} />
        </div>
      )}
      {corriger && clip.gameId != null && <RattacherClip clip={clip} sauf={clip.gameId} />}
    </figure>
  );
}

import { EyeIcon, EyeOffIcon, PlayIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ClipMiniature, ClipVideo } from "@/components/clip-video";
import { Confirmer } from "@/components/confirmer";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { useRelireLesClips } from "@/components/rattachement-de-clip";
import { Seg } from "@/components/seg";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { grouperParJourDAjout, libelleDeGame, tailleLabel } from "@/lib/clips";
import { cn } from "@/lib/utils";

type Clip = Schemas["ClipDeLaListe"];

const TAILLE_DE_PAGE = 50;

/** Les clips par date d'ajout. Tous passent en fond, l'un après l'autre, sauf ceux qu'on masque. */
export function ClipsAdmin() {
  const [vue, setVue] = useState<"tous" | "masques">("tous");
  const [luId, setLuId] = useState<number | null>(null);
  const [aSupprimer, setASupprimer] = useState<Clip | null>(null);
  const [supprime, setSupprime] = useState(false);
  const relire = useRelireLesClips();
  const clips = $api.useInfiniteQuery(
    "get",
    "/clips",
    { params: { query: { taille: TAILLE_DE_PAGE, ...(vue === "masques" ? { masques: true } : {}) } } },
    {
      initialPageParam: 1,
      pageParamName: "page",
      getNextPageParam: (page) => (page.page * page.taille < page.total ? page.page + 1 : undefined),
    },
  );
  const masquer = $api.useMutation("put", "/clips/{id}/masque-du-fond", { onSuccess: relire });
  const remettre = $api.useMutation("delete", "/clips/{id}/masque-du-fond", { onSuccess: relire });
  const supprimer = $api.useMutation("delete", "/clips/{id}", {
    onSuccess: async () => {
      setSupprime(true);
      await relire();
    },
  });

  const affiches = clips.data?.pages.flatMap((page) => page.items) ?? [];
  const lu = affiches.find((c) => c.id === luId);
  const erreur = masquer.error ?? remettre.error ?? supprimer.error;

  const actions = (clip: Clip) => {
    const params = { params: { path: { id: clip.id } } };
    return (
      <span className="flex shrink-0 gap-1">
        <Button
          variant="outline"
          aria-label={`${clip.masqueDuFond ? "Remettre" : "Masquer"} ${clip.nomFichier}`}
          disabled={masquer.isPending || remettre.isPending}
          onClick={() => (clip.masqueDuFond ? remettre : masquer).mutate(params)}
        >
          {clip.masqueDuFond ? <EyeIcon /> : <EyeOffIcon />}
          {clip.masqueDuFond ? "Remettre" : "Masquer"}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-rouge"
          aria-label={`Supprimer ${clip.nomFichier}`}
          title="Supprimer"
          disabled={supprimer.isPending}
          onClick={() => setASupprimer(clip)}
        >
          <Trash2Icon />
        </Button>
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-doux">Les clips passent en fond de la page Ce soir, l'un après l'autre. Un clip masqué reste dans sa soirée.</p>
        <Seg
          label="Afficher"
          valeur={vue}
          onChange={setVue}
          options={[
            ["tous", "Tous"],
            ["masques", "Masqués"],
          ]}
        />
      </div>
      {erreur != null && <ErrorAlert error={erreur} />}
      {supprime && <p role="status">Clip supprimé.</p>}
      {clips.isPending ? (
        <LoadingRows />
      ) : clips.isError ? (
        <ErrorAlert error={clips.error} />
      ) : affiches.length === 0 ? (
        <p className="rounded-xl bg-plan p-8 text-doux">
          {vue === "masques" ? "Aucun clip masqué : ils passent tous en fond." : "Aucun clip. Poste une vidéo dans le salon Discord des clips, elle arrive ici."}
        </p>
      ) : (
        grouperParJourDAjout(affiches).map(({ jour, clips: duJour }) => {
          const date = new Date(`${jour}T12:00:00`);
          const partie = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("fr-FR", options);
          return (
            <section
              key={jour}
              aria-label={partie({ weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              className="grid gap-x-8 gap-y-3 lg:grid-cols-[130px_minmax(0,1fr)]"
            >
              <h2 className="flex items-baseline gap-3 self-start lg:sticky lg:top-20 lg:block">
                <span className="titre block text-7xl">{date.getDate()}</span>
                <span className="block font-semibold first-letter:uppercase">{partie({ month: "long", year: "numeric" })}</span>
                <span className="block text-doux">{partie({ weekday: "long" })}</span>
              </h2>
              <ul className="grid gap-x-3 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
                {duJour.map((clip) => (
                  <li key={clip.id} className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      aria-label={`Lire ${clip.nomFichier}`}
                      onClick={() => setLuId(clip.id)}
                      className="scene group relative block overflow-hidden rounded-xl text-white"
                    >
                      <ClipMiniature clipId={clip.id} className={cn(clip.masqueDuFond && "brightness-45 grayscale")} />
                      <span className="absolute bottom-3 left-3 flex size-11 items-center justify-center rounded-full bg-white text-black transition-transform group-hover:scale-110">
                        <PlayIcon aria-hidden className="size-5 fill-current" />
                      </span>
                      <span className="chiffre absolute right-3 bottom-3 rounded bg-black/80 px-2 py-0.5 text-sm">{tailleLabel(clip.taille)}</span>
                      {clip.masqueDuFond && (
                        <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded bg-black/80 px-2 py-1 text-sm">
                          <EyeOffIcon aria-hidden className="size-4" />
                          Masqué du fond
                        </span>
                      )}
                    </button>
                    <div className="flex items-center gap-1">
                      <p className="min-w-0 flex-1">
                        <strong className="block truncate">{clip.nomFichier}</strong>
                        <span className="text-sm text-doux">
                          {clip.auteurNom}, {clip.game ? libelleDeGame(clip.game) : "sans game"}
                        </span>
                      </p>
                      {actions(clip)}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
      {clips.hasNextPage && (
        <Button variant="outline" className="self-center" disabled={clips.isFetchingNextPage} onClick={() => clips.fetchNextPage()}>
          Charger plus de clips
        </Button>
      )}
      {lu && (
        <Dialog open onOpenChange={(ouvert) => !ouvert && setLuId(null)}>
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle className="truncate">{lu.nomFichier}</DialogTitle>
              <DialogDescription>
                Par {lu.auteurNom}, {lu.game ? libelleDeGame(lu.game) : "sans game"}
              </DialogDescription>
            </DialogHeader>
            <ClipVideo clipId={lu.id} />
            <DialogFooter>{actions(lu)}</DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {aSupprimer && (
        <Confirmer
          titre="Supprimer ce clip ?"
          texte={`« ${aSupprimer.nomFichier} » disparaît du site, du fond et de sa soirée, pour de bon. Pour seulement l'enlever du fond, masque-le.`}
          bouton="Supprimer"
          onNon={() => setASupprimer(null)}
          onOui={() => {
            setSupprime(false);
            supprimer.mutate({ params: { path: { id: aSupprimer.id } } });
            setASupprimer(null);
          }}
        />
      )}
    </div>
  );
}

import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon, CrownIcon, DownloadIcon, EyeIcon, EyeOffIcon, RefreshCwIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { victoiresPourGagner } from "@/components/affiche";
import { Confirmer } from "@/components/confirmer";
import { CopyField } from "@/components/copy-field";
import { EtatDuDm } from "@/components/etat-du-dm";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { LIEN_DU_COMPANION, lienCapitaineUrl, lienSpectateurUrl } from "@/lib/liens";
import { parRole } from "@/lib/picker";
import { cn } from "@/lib/utils";

/** Fréquence de lecture de l'écran : « rejoint » et « prêt » des Capitaines et état de leurs DM, comme la Draft de champions. */
const POLLING_PREPARATION_MS = 3000;

const heureLabel = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

type Series = Schemas["SeriesResponse"];
type Liens = Schemas["LiensSerieResponse"];
type Equipe = "A" | "B";

const equipes = ["A", "B"] as const;

/**
 * L'Écran de préparation (ADR 0017), réservé à l'organisateur : les deux Capitaines face à face et leur état, puis leurs
 * Liens et le Lien spectateur. Les rôles se règlent sur les Liens capitaine (ADR 0030), le side de la game 1 à la création. Les secrets ne se trouvent qu'ici.
 */
export function PreparationDeSerie({ series }: { series: Series }) {
  const params = { params: { path: { id: series.seriesId } } };
  // Relu toutes les 3 s : l'état « rejoint » et « prêt » des Capitaines et l'état de leurs DM.
  const liens = $api.useQuery("get", "/series/{id}/liens", params, { refetchInterval: POLLING_PREPARATION_MS });

  return (
    <>
      <FaceAFace series={series} liens={liens.data} />
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-3 pt-6 pb-24 sm:px-6">
        <div>
          <h1 className="titre text-5xl">Prépare la Série</h1>
          <p className="mt-2 text-lg text-zinc-300">
            {series.modeDeDraft === "BlindPick"
              ? "Envoie les liens : chaque capitaine vérifie les rôles de son équipe sur son lien, puis se met prêt. En Blind pick, pas de draft sur le site : la game démarre dès que les deux sont prêts."
              : "Envoie les liens : chaque capitaine vérifie les rôles de son équipe sur son lien, puis se met prêt. La draft démarre toute seule dès que les deux le sont."}
          </p>
        </div>
        <LiensDeSerie seriesId={series.seriesId} />
      </div>
    </>
  );
}

/**
 * Les Liens d'une Série : capitaines (renouvelables), spectateur et Companion. Sur l'Écran de préparation et, pendant
 * toute la Série, sur la page Soirée et celle de la game en cours. Réservé à l'organisateur connecté : les secrets ne se trouvent qu'ici.
 */
export function LiensDeSerie({ seriesId, titre = "Liens" }: { seriesId: number; titre?: string }) {
  const queryClient = useQueryClient();
  const params = { params: { path: { id: seriesId } } };
  const [cache, setCache] = useState(false);
  const [demande, setDemande] = useState<Equipe | null>(null);
  const liens = $api.useQuery("get", "/series/{id}/liens", params, { refetchInterval: POLLING_PREPARATION_MS });
  const renouveler = $api.useMutation("post", "/series/{id}/liens/{equipe}/renouveler", {
    onSuccess: (data: Liens) => queryClient.setQueryData(["get", "/series/{id}/liens", params], data),
  });

  return (
    <section aria-labelledby={`liens-${seriesId}`} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`liens-${seriesId}`} className="titre text-4xl">
          {titre}
        </h2>
        <Button variant="outline" aria-pressed={cache} title="Pour partager son écran sans montrer les liens" onClick={() => setCache(!cache)}>
          {cache ? <EyeIcon /> : <EyeOffIcon />}
          {cache ? "Afficher" : "Cacher"}
        </Button>
      </div>
      {liens.isPending ? (
        <LoadingRows />
      ) : liens.isError ? (
        <ErrorAlert error={liens.error} />
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {equipes.map((equipe) => (
            <div key={equipe} className="flex flex-col gap-3 rounded-xl bg-plan p-4">
              <CopyField
                id={`lien-capitaine-${equipe}`}
                label={`Lien capitaine de l'Équipe ${equipe}`}
                value={lienCapitaineUrl(equipe === "A" ? liens.data.lienCapitaineA : liens.data.lienCapitaineB)}
                cache={cache}
              >
                <Button variant="ghost" title="Renouveler, l'ancien ne marchera plus" disabled={renouveler.isPending} onClick={() => setDemande(equipe)}>
                  <RefreshCwIcon />
                  Renouveler
                </Button>
              </CopyField>
              <EtatDuDm
                equipe={equipe}
                dm={equipe === "A" ? liens.data.dmA : liens.data.dmB}
                rejoint={(equipe === "A" ? liens.data.capitaineARejointLe : liens.data.capitaineBRejointLe) != null}
              />
            </div>
          ))}
          <div className="flex flex-col gap-3 rounded-xl bg-plan p-4">
            <CopyField id="lien-spectateur" label="Lien spectateur" value={lienSpectateurUrl(liens.data.lienSpectateur)} />
            <p className="text-sm text-doux">Pour tous les autres, en lecture seule.</p>
          </div>
          <section aria-labelledby={`companion-${seriesId}`} className="flex flex-col gap-3 rounded-xl bg-plan p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 id={`companion-${seriesId}`} className="titre text-3xl">
                Companion
              </h3>
              <Button asChild variant="outline">
                <a href={LIEN_DU_COMPANION}>
                  <DownloadIcon />
                  Télécharger (Windows)
                </a>
              </Button>
            </div>
            <p className="text-sm text-doux">Un seul joueur le lance sur son PC. Il trouve la série et envoie les stats tout seul.</p>
          </section>
        </div>
      )}
      {renouveler.isError && <ErrorAlert error={renouveler.error} />}
      {demande && (
        <Confirmer
          titre="Renouveler ?"
          texte={`Lien capitaine de l'Équipe ${demande} : l'ancien ne marchera plus.`}
          bouton="Renouveler"
          onNon={() => setDemande(null)}
          onOui={() => {
            renouveler.mutate({ params: { path: { id: seriesId, equipe: demande } } });
            setDemande(null);
          }}
        />
      )}
    </section>
  );
}

/** Les deux Capitaines en grand : gris tant qu'ils n'ont pas ouvert leur lien, en couleur quand ils sont prêts. */
function FaceAFace({ series, liens }: { series: Series; liens: Liens | undefined }) {
  const numero = series.games.length + 1;
  return (
    <section aria-label={`Capitaines de la game ${numero}`} className="face">
      {equipes.map((equipe) => {
        const joueurs = equipe === "A" ? series.teamA : series.teamB;
        const capitaine = joueurs.find((p) => p.playerId === (equipe === "A" ? series.capitaineA : series.capitaineB));
        const rejointLe = (equipe === "A" ? liens?.capitaineARejointLe : liens?.capitaineBRejointLe) ?? null;
        const pretLe = (equipe === "A" ? liens?.capitaineAPretLe : liens?.capitaineBPretLe) ?? null;
        const droite = equipe === "B";
        return (
          <Fragment key={equipe}>
            {droite && <Score series={series} numero={numero} />}
            <div className={cn("moitie", equipe.toLowerCase())}>
              <PortraitJoueur
                large
                playerId={capitaine?.playerId}
                prenom={capitaine?.prenom ?? "?"}
                className={cn("fond", !pretLe && (rejointLe ? "brightness-60" : "brightness-50 grayscale"))}
              />
              <span className="absolute inset-0 bg-linear-to-t from-black via-black/40 to-transparent" />
              <span
                className={cn(
                  "absolute inset-x-0 bottom-0 h-2 bg-vert transition-transform duration-500",
                  droite ? "origin-right" : "origin-left",
                  !pretLe && "scale-x-0",
                )}
              />
              <div role="group" aria-label={`Équipe ${equipe}`} className={cn("texte", droite && "items-end text-right")}>
                <span className="flex items-center gap-2 text-lg">
                  <CrownIcon aria-hidden className="size-5 text-or" />
                  Équipe {equipe}
                </span>
                <span aria-label={`Capitaine de l'Équipe ${equipe}`} className="titre text-[clamp(56px,7.5vw,116px)]">
                  {capitaine?.prenom ?? "Pas encore désigné"}
                </span>
                {liens && <EtatCapitaine equipe={equipe} rejointLe={rejointLe} pretLe={pretLe} />}
                <ul aria-label="Coéquipiers" className="mt-3 flex gap-1.5">
                  {parRole(joueurs)
                    .filter((p) => p !== capitaine)
                    .map((p) => (
                      <li key={p.playerId} className="relative h-24 w-16 overflow-hidden rounded-md text-left sm:h-28 sm:w-20">
                        <PortraitJoueur playerId={p.playerId} prenom={p.prenom} />
                        <span className="absolute inset-0 bg-linear-to-t from-black/95 to-transparent to-60%" />
                        {p.role && (
                          <span className="absolute top-1 right-1">
                            <IconeRole role={p.role} className="size-5" />
                          </span>
                        )}
                        <span className="titre absolute inset-x-1.5 bottom-1.5 truncate text-lg sm:text-xl">{p.prenom}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </Fragment>
        );
      })}
    </section>
  );
}

function Score({ series, numero }: { series: Series; numero: number }) {
  const manches = victoiresPourGagner(series.format);
  return (
    <div className="lame-score">
      <div className="contenu">
        <img src="/logo.png" alt="" className="hidden size-14 rounded-full object-cover md:block" />
        {numero > 1 ? (
          <div className="flex items-center gap-6 text-[84px] md:flex-col md:gap-5 md:text-[clamp(110px,16vh,170px)]">
            {[series.teamAWins, series.teamBWins].map((victoires, i) => (
              <span key={i} className="flex flex-col items-center gap-3">
                <span className="titre">{victoires}</span>
                <span aria-hidden className="flex gap-1.5">
                  {Array.from({ length: manches }, (_, m) => (
                    <span key={m} className={cn("h-2 w-5", m < victoires ? "bg-white" : "bg-white/20")} />
                  ))}
                </span>
              </span>
            ))}
          </div>
        ) : (
          <span className="flex items-baseline gap-3 md:flex-col md:items-center md:gap-1">
            <span className="titre text-4xl md:text-5xl">Game</span>
            <span className="titre text-[84px] md:text-[clamp(150px,24vh,230px)]">1</span>
          </span>
        )}
        <div className="text-center text-[15px] leading-snug">
          {numero > 1 && <span className="block font-semibold">Game {numero}</span>}
          <span className="block">BO{series.format}</span>
          {series.fearless && <span className="block">Fearless</span>}
        </div>
      </div>
    </div>
  );
}

/**
 * L'état d'un Capitaine : a-t-il rejoint (ouvert son lien) et est-il prêt ? Les deux arrivent par la
 * lecture régulière des liens ; quand les deux sont prêts, la draft démarre sans action de l'organisateur.
 */
export function EtatCapitaine({ equipe, rejointLe, pretLe }: { equipe: Equipe; rejointLe: string | null; pretLe: string | null }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Etat
        label={`État du Capitaine de l'Équipe ${equipe}`}
        ok={rejointLe != null}
        texte={rejointLe ? `Rejoint à ${heureLabel(rejointLe)}` : "Pas encore rejoint"}
      />
      <Etat label={`Prêt du Capitaine de l'Équipe ${equipe}`} ok={pretLe != null} texte={pretLe ? `Prêt à ${heureLabel(pretLe)}` : "Pas encore prêt"} />
    </div>
  );
}

function Etat({ label, ok, texte }: { label: string; ok: boolean; texte: string }) {
  return (
    <p
      role="status"
      aria-label={label}
      className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 text-[15px] font-semibold", ok ? "bg-vert text-black" : "bg-fond/75 text-white")}
    >
      {ok ? <CheckIcon aria-hidden className="size-5" /> : <span aria-hidden className="pouls size-2.5 rounded-full bg-or" />}
      {texte}
    </p>
  );
}

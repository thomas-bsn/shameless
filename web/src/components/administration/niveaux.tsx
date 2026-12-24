import { useQueries, useQueryClient } from "@tanstack/react-query";
import { MinusIcon, PlusIcon, SearchIcon } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ActualisationRiotPanel, BoutonActualiserJoueur } from "@/components/administration/actualisation-riot";
import { EmblemeDeRang } from "@/components/emblemes-de-rang";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { SelecteurDePeak } from "@/components/selecteur-de-peak";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { anime } from "@/lib/anime";
import { COST_TIERS, type CostTier, costText, costTier } from "@/lib/cost";
import { rankLabel } from "@/lib/ranks";
import { costTierFond, costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Joueur = Schemas["PlayerDto"];

const COST_MIN = 1;
const COST_MAX = 6;
const PALIERS = [...COST_TIERS].reverse();
const PAR_RANG = 3;
const PAR_PALIER = 12;

const borner = (cost: number) => Math.round(Math.min(COST_MAX, Math.max(COST_MIN, cost)) * 10) / 10;

/** Le cost sous le pointeur : chaque palier occupe un sixième de l'échelle, quelle que soit son étendue. */
export function costDepuisLaPosition(part: number): number {
  const position = Math.min(5.999, Math.max(0, part * PALIERS.length));
  const palier = Math.floor(position);
  const bas = palier === 0 ? COST_MIN : palier + 0.5;
  const haut = palier === PALIERS.length - 1 ? COST_MAX : palier + 1.4;
  return borner(bas + (position - palier) * (haut - bas));
}

const COLONNES = [
  "col-start-1", "col-start-2", "col-start-3", "col-start-4", "col-start-5", "col-start-6",
  "col-start-7", "col-start-8", "col-start-9", "col-start-10", "col-start-11", "col-start-12",
  "col-start-[13]", "col-start-[14]", "col-start-[15]", "col-start-[16]", "col-start-[17]", "col-start-[18]",
];
/** Les rangs montent depuis le bas de l'échelle. */
const RANGS = ["row-start-4", "row-start-3", "row-start-2", "row-start-1"];

/** Le cost se règle en glissant un joueur sur l'échelle : on voit tout le monde en même temps. */
export function Niveaux() {
  const players = $api.useQuery("get", "/players");
  if (players.isPending) return <LoadingRows />;
  if (players.isError) return <ErrorAlert error={players.error} />;
  if (players.data.length === 0) return <p className="text-doux">Aucun joueur.</p>;
  return <Echelle joueurs={players.data} />;
}

function Echelle({ joueurs }: { joueurs: Joueur[] }) {
  const queryClient = useQueryClient();
  const costs = useQueries({
    queries: joueurs.map((p) => $api.queryOptions("get", "/players/{playerId}/cost", { params: { path: { playerId: p.id } } })),
  });
  const departs = new Map(joueurs.map((p, i) => [p.id, costs[i]?.data?.costDeDepart ?? p.currentCost]));
  const [regles, setRegles] = useState<Record<number, number>>({});
  const [choisi, setChoisi] = useState(joueurs[0]!.id);
  const [recherche, setRecherche] = useState("");
  const [palier, setPalier] = useState<CostTier | null>(null);
  const [enregistrement, setEnregistrement] = useState<{ enCours: boolean; erreur: unknown }>({ enCours: false, erreur: null });
  const enregistrer = $api.useMutation("put", "/players/{playerId}/cost");
  const rail = useRef<HTMLDivElement>(null);
  const tenu = useRef<number | null>(null);

  const depart = (id: number) => departs.get(id) ?? COST_MIN;
  const cost = (id: number) => regles[id] ?? depart(id);
  const modifie = (id: number) => cost(id) !== depart(id);
  const modifies = joueurs.filter((p) => modifie(p.id));
  const regler = (id: number, valeur: number) => setRegles((tous) => ({ ...tous, [id]: borner(valeur) }));

  const glisser = (e: PointerEvent) => {
    const cadre = rail.current?.getBoundingClientRect();
    if (tenu.current === null || !cadre?.width) return;
    regler(tenu.current, costDepuisLaPosition((e.clientX - cadre.left) / cadre.width));
  };
  const auClavier = (e: KeyboardEvent, id: number) => {
    const pas = e.key === "ArrowRight" || e.key === "ArrowUp" ? 0.1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -0.1 : 0;
    if (!pas) return;
    e.preventDefault();
    regler(id, cost(id) + pas);
  };

  const enregistrerTout = async () => {
    setEnregistrement({ enCours: true, erreur: null });
    let erreur: unknown = null;
    try {
      for (const p of modifies) {
        await enregistrer.mutateAsync({ params: { path: { playerId: p.id } }, body: { cost: cost(p.id) } });
      }
    } catch (e) {
      erreur = e;
    }
    // Un réglage enregistré devient le cost de départ : seuls ceux qui ont échoué restent « modifiés ».
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["get", "/players/{playerId}/cost"] }),
      queryClient.invalidateQueries({ queryKey: ["get", "/players"] }),
    ]);
    if (erreur === null) setRegles({});
    setEnregistrement({ enCours: false, erreur });
  };

  const terme = recherche.trim().toLowerCase();
  const liste = terme
    ? joueurs.filter((p) => p.prenom.toLowerCase().includes(terme))
    : palier && joueurs.filter((p) => costTier(cost(p.id)) === palier);
  const joueur = (liste ?? joueurs).find((p) => p.id === choisi) ?? (liste ?? joueurs)[0];

  // Trois portraits par rang, quatre rangs au plus par palier ; au-delà, « +12 » ouvre le palier en entier.
  // Celui qu'on règle et ceux qu'on vient de changer restent toujours visibles.
  const places = new Map<number, { colonne: number; rang: number }>();
  const caches = PALIERS.map((t, k) => {
    const duPalier = joueurs.filter((p) => costTier(cost(p.id)) === t).sort((a, b) => cost(a.id) - cost(b.id) || a.prenom.localeCompare(b.prenom, "fr"));
    const garde = (p: Joueur) => p.id === choisi || modifie(p.id);
    const vus =
      duPalier.length > PAR_PALIER
        ? [...duPalier.filter(garde), ...duPalier.filter((p) => !garde(p))].slice(0, PAR_PALIER - 1).sort((a, b) => cost(a.id) - cost(b.id))
        : duPalier;
    vus.forEach((p, n) => places.set(p.id, { colonne: k * PAR_RANG + (n % PAR_RANG), rang: Math.floor(n / PAR_RANG) }));
    return duPalier.length - vus.length;
  });

  const etiquette = (p: Joueur) => (
    <>
      <PortraitJoueur playerId={p.id} prenom={p.prenom} className="pointer-events-none" />
      <span className="absolute inset-x-0 bottom-0 bg-black/80 py-0.5 text-center text-xs leading-tight font-semibold">
        <span className="block truncate px-0.5">{p.prenom}</span>
        <span className={cn("chiffre", costTierTexte[costTier(cost(p.id))])}>{costText(cost(p.id))}</span>
      </span>
    </>
  );
  const contour = (p: Joueur) => (p.id === joueur?.id ? "z-10 ring-3 ring-white" : modifie(p.id) ? "ring-2 ring-or" : "hover:brightness-125");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-doux">Glisse un joueur pour régler son cost de départ. Une fois fixé, les games suivantes ne l'écrasent plus.</p>
        <label className="relative">
          <SearchIcon aria-hidden className="absolute top-3 left-3.5 size-5 text-doux" />
          <Input
            type="search"
            aria-label="Rechercher un joueur"
            placeholder="Chercher un joueur"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="w-56 pl-11"
          />
        </label>
      </div>
      <ActualisationRiotPanel />

      {liste ? (
        <section aria-label={terme ? "Résultats" : `Palier ${palier}`} className="flex flex-col gap-4 rounded-xl bg-plan p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-3 text-lg">
              {!terme && palier && <span className={cn("titre text-5xl", costTierTexte[palier])}>{palier}</span>}
              {liste.length === 0 ? "Aucun joueur ne correspond." : `${liste.length} joueur${liste.length > 1 ? "s" : ""}`}
            </h2>
            <Button
              variant="outline"
              onClick={() =>
                anime(() => {
                  setRecherche("");
                  setPalier(null);
                })
              }
            >
              Revenir à l'échelle
            </Button>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2">
            {[...liste]
              .sort((a, b) => a.prenom.localeCompare(b.prenom, "fr", { numeric: true }))
              .map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-label={`Régler ${p.prenom}`}
                    aria-pressed={p.id === joueur?.id}
                    onClick={() => setChoisi(p.id)}
                    className={cn("relative block h-22 w-full overflow-hidden rounded-md", contour(p))}
                  >
                    {etiquette(p)}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="flex min-w-[1100px] flex-col gap-2 pt-1">
            <div ref={rail} className="grid grid-cols-18 justify-items-center">
              {joueurs.map((p) => {
                const place = places.get(p.id);
                if (!place) return null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="slider"
                    aria-label={`Cost de ${p.prenom}`}
                    aria-valuemin={COST_MIN}
                    aria-valuemax={COST_MAX}
                    aria-valuenow={cost(p.id)}
                    onKeyDown={(e) => auClavier(e, p.id)}
                    onFocus={() => setChoisi(p.id)}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      tenu.current = p.id;
                      setChoisi(p.id);
                    }}
                    onPointerMove={glisser}
                    onPointerUp={() => (tenu.current = null)}
                    onPointerCancel={() => (tenu.current = null)}
                    className={cn(
                      "relative my-1 h-19 w-14 cursor-grab touch-none overflow-hidden rounded-md select-none active:cursor-grabbing",
                      COLONNES[place.colonne],
                      RANGS[place.rang],
                      contour(p),
                    )}
                  >
                    {etiquette(p)}
                  </button>
                );
              })}
              {caches.map(
                (n, k) =>
                  n > 0 && (
                    <button
                      key={PALIERS[k]}
                      type="button"
                      aria-label={`Voir les ${n} autres joueurs en ${PALIERS[k]}`}
                      onClick={() => anime(() => setPalier(PALIERS[k]!))}
                      className={cn("titre row-start-1 my-1 h-19 w-14 rounded-md bg-plan2 text-2xl hover:bg-white hover:text-black", COLONNES[k * PAR_RANG + 2])}
                    >
                      +{n}
                    </button>
                  ),
              )}
            </div>
            <div className="grid h-11 grid-cols-6 gap-1">
              {PALIERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-label={`Voir tout le palier ${t}`}
                  onClick={() => anime(() => setPalier(t))}
                  className={cn("titre text-3xl text-black hover:brightness-110", costTierFond[t])}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {modifies.length > 0 && (
        <div role="region" aria-label="Costs modifiés" className="surgit sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 pl-5 text-black shadow-2xl">
          <span>
            {modifies.length > 5 ? (
              <strong>{modifies.length} joueurs modifiés</strong>
            ) : (
              modifies.map((p) => (
                <span key={p.id} className="mr-4 inline-block">
                  <strong>{p.prenom}</strong> {costText(depart(p.id))} devient {costText(cost(p.id))}
                </span>
              ))
            )}
          </span>
          <span className="flex gap-2">
            <button type="button" className="min-h-11 px-4 font-medium" disabled={enregistrement.enCours} onClick={() => setRegles({})}>
              Annuler
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-black px-5 font-semibold text-white disabled:opacity-40"
              disabled={enregistrement.enCours}
              onClick={() => void enregistrerTout()}
            >
              Enregistrer
            </button>
          </span>
        </div>
      )}
      {enregistrement.erreur !== null && <ErrorAlert error={enregistrement.erreur} />}

      {joueur && (
        <JoueurRegle
          key={joueur.id}
          joueur={joueur}
          cost={cost(joueur.id)}
          etat={costs[joueurs.indexOf(joueur)]}
          onRegler={(delta) => regler(joueur.id, cost(joueur.id) + delta)}
        />
      )}
    </div>
  );
}

/** Le joueur choisi : cost au dixième, source, peak et actualisation Riot. */
function JoueurRegle({
  joueur,
  cost,
  etat,
  onRegler,
}: {
  joueur: Joueur;
  cost: number;
  etat: { data?: Schemas["PlayerCostResponse"]; error: unknown } | undefined;
  onRegler: (delta: number) => void;
}) {
  return (
    <section aria-label={`Réglages de ${joueur.prenom}`} className="scene croise relative overflow-hidden rounded-xl bg-plan p-6 text-white">
      <PortraitJoueur large playerId={joueur.id} prenom={joueur.prenom} />
      <span className="absolute inset-0 bg-black/75" />
      <div className="relative flex flex-wrap items-center gap-x-10 gap-y-5">
        <div>
          <h2 className="titre text-6xl">{joueur.prenom}</h2>
          {etat?.data && (
            <p className={etat.data.sourceDuCostDeDepart === "FixeParAdmin" ? "text-or" : "text-zinc-200"}>
              {etat.data.sourceDuCostDeDepart === "FixeParAdmin" ? "Cost fixé par un admin" : "Cost calculé"}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Diminuer le cost" disabled={cost <= COST_MIN} onClick={() => onRegler(-0.1)}>
            <MinusIcon />
          </Button>
          <output aria-label="Cost de départ" className="w-20 text-center">
            <span className={cn("titre block text-2xl", costTierTexte[costTier(cost)])}>{costTier(cost)}</span>
            <span className="titre block text-5xl">{costText(cost)}</span>
          </output>
          <Button variant="outline" size="icon" aria-label="Augmenter le cost" disabled={cost >= COST_MAX} onClick={() => onRegler(0.1)}>
            <PlusIcon />
          </Button>
        </div>
        <Peak player={joueur} />
        <div className="flex items-center gap-3">
          <EmblemeDeRang tier={joueur.rankTier} className="size-12" />
          <div className="flex flex-col items-start gap-1">
            <span>{rankLabel(joueur.rankTier, joueur.rankDivision, joueur.lp)}</span>
            <BoutonActualiserJoueur playerId={joueur.id} prenom={joueur.prenom} />
          </div>
        </div>
      </div>
      {etat?.error != null && <ErrorAlert error={etat.error} />}
    </section>
  );
}

const aUnPeak = (p: Joueur) => p.peakTier !== null && p.peakTier !== "UNRANKED";

function Peak({ player }: { player: Joueur }) {
  const queryClient = useQueryClient();
  const path = { playerId: player.id };
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["get", "/players"] });
  const [saisie, setSaisie] = useState(false);
  const renseigner = $api.useMutation("post", "/players/{playerId}/peak", {
    onSuccess: async () => {
      setSaisie(false);
      await rafraichir();
    },
  });
  const effacer = $api.useMutation("delete", "/players/{playerId}/peak", { onSuccess: rafraichir });

  if (saisie) {
    return (
      <SelecteurDePeak
        enCours={renseigner.isPending}
        erreur={renseigner.error}
        onAnnuler={() => setSaisie(false)}
        onValider={(peak) => renseigner.mutate({ params: { path }, body: peak })}
      />
    );
  }
  if (!aUnPeak(player)) {
    return (
      <Button variant="outline" onClick={() => setSaisie(true)}>
        <PlusIcon />
        Renseigner le peak
      </Button>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <span className="flex items-center gap-2">
        Peak {rankLabel(player.peakTier, player.peakDivision, player.peakLp)}
        {player.peakSeason && <Badge variant="outline">{player.peakSeason}</Badge>}
      </span>
      <Button variant="ghost" size="sm" className="-ml-3 text-rouge" disabled={effacer.isPending} onClick={() => effacer.mutate({ params: { path } })}>
        Effacer le peak
      </Button>
      {effacer.isError && <ErrorAlert error={effacer.error} />}
    </div>
  );
}

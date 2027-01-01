import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Schemas } from "@/api/client";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { EtiquettePlacement, LogoDuCost, RankIcon } from "@/components/rank";
import { Button } from "@/components/ui/button";
import { COST_TIERS, costText, type CostTier, costTier, evolutionDuCost, groupByCostTier } from "@/lib/cost";
import { matchesPlayerOrRole } from "@/lib/players";
import { rankLabel, roleDeJeu } from "@/lib/ranks";
import { compareRanks, displayRank } from "@/lib/soloq";
import { costTierFond, costTierTexte } from "@/lib/tier-styles";
import { useLargeur } from "@/lib/use-largeur";
import { cn } from "@/lib/utils";

type Joueur = Schemas["PlayerDto"];

interface Marche {
  cle: CostTier;
  joueurs: Joueur[];
  /** Combien de joueurs ne tiennent pas sur la marche. */
  reste: number;
}

/** De la marche la plus basse à la plus haute. */
const HAUTEURS = ["h-14", "h-20", "h-26", "h-32", "h-38", "h-44"];
/** Au-delà de quatre joueurs, une marche les range sur deux lignes. */
const colonnesDe = (n: number) => (n > 4 ? Math.ceil(n / 2) : Math.max(1, n));

/** Une ou deux lignes, du meilleur en haut à gauche au plus bas en bas à droite ; « +12 » ferme la dernière. */
function lignesDe({ joueurs, reste }: Marche): Joueur[][] {
  const parLigne = colonnesDe(joueurs.length + (reste > 0 ? 1 : 0));
  return parLigne < joueurs.length ? [joueurs.slice(0, parLigne), joueurs.slice(parLigne)] : [joueurs];
}

/** À cost égal, le meilleur rang d'abord. */
const parCostPuisRang = (a: Joueur, b: Joueur) => b.currentCost - a.currentCost || compareRanks(displayRank(b), displayRank(a));

/** Les six marches restent, même vides : la hauteur dit le palier. */
function marchesDe(joueurs: Joueur[]): Marche[] {
  const parCost = new Map(groupByCostTier(joueurs).map((g) => [g.tier, g.players]));
  return COST_TIERS.map((tier) => ({
    cle: tier,
    joueurs: [...(parCost.get(tier) ?? [])].sort(parCostPuisRang),
    reste: 0,
  })).reverse();
}

/** Garde l'escalier lisible quel que soit le nombre de joueurs : les marches trop larges montrent les premiers, puis « +12 ». */
function tenir(marches: Marche[], place: number, choisi: number | undefined): Marche[] {
  const largeurs = marches.map((m) => colonnesDe(m.joueurs.length));
  while (largeurs.reduce((a, b) => a + b, 0) > place && Math.max(...largeurs) > 2) largeurs[largeurs.indexOf(Math.max(...largeurs))]!--;
  return marches.map((m, i) => {
    if (largeurs[i] === colonnesDe(m.joueurs.length)) return m;
    const visibles = largeurs[i]! * 2 - 1;
    const vus = m.joueurs.slice(0, visibles);
    const lui = m.joueurs.find((j) => j.id === choisi);
    if (lui && !vus.includes(lui)) vus[visibles - 1] = lui;
    return { ...m, joueurs: vus, reste: m.joueurs.length - visibles };
  });
}

/** Un portrait et son écart, en pixels : de quoi compter ceux qui tiennent dans la largeur. */
const PORTRAIT_PX = 66;

/** Les Joueurs en escalier, du plus petit au plus grand cost ; celui qu'on vise prend toute la scène. */
export function EscalierDesJoueurs({
  joueurs,
  recherche,
  victoires,
  hontes,
  onReste,
}: {
  joueurs: Joueur[];
  recherche: string;
  victoires: ReadonlyMap<number, number>;
  hontes: ReadonlyMap<number, number>;
  /** Ouvre la liste sur le palier de la marche. */
  onReste: (palier: string) => void;
}) {
  const largeur = useLargeur();
  const [vise, setVise] = useState<number | null>(null);
  const escalier = useRef<HTMLDivElement>(null);
  /** L'appui en cours vient d'un doigt ou d'un stylet, pas de la souris ni du clavier. */
  const auDoigt = useRef(false);
  const toutes = useMemo(() => marchesDe(joueurs), [joueurs]);
  const trouve = recherche.trim() ? joueurs.find((j) => matchesPlayerOrRole(j, recherche)) : undefined;
  const joueur = trouve ?? joueurs.find((j) => j.id === vise) ?? toutes.findLast((m) => m.joueurs.length > 0)?.joueurs[0];
  const marches = useMemo(() => tenir(toutes, Math.max(16, Math.floor((largeur - 48) / PORTRAIT_PX)), joueur?.id), [toutes, largeur, joueur?.id]);

  // Sur téléphone l'escalier défile : il s'ouvre du côté des meilleurs.
  useEffect(() => {
    if (escalier.current) escalier.current.scrollLeft = escalier.current.scrollWidth;
  }, []);

  useEffect(() => {
    const ordre = toutes.flatMap((m) => m.joueurs.map((j) => j.id));
    const touche = (e: KeyboardEvent) => {
      const pas = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!pas || !joueur || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      setVise(ordre[(ordre.indexOf(joueur.id) + pas + ordre.length) % ordre.length]!);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [toutes, joueur]);

  if (!joueur) return null;
  return (
    <>
      <div aria-hidden className="absolute inset-x-0 top-0 h-[74%]">
        <FondDuJoueur key={joueur.id} joueur={joueur} />
        <span className="absolute inset-0 bg-linear-to-t from-fond via-transparent to-transparent" />
      </div>
      <div className="absolute inset-y-0 left-0 w-3/4 bg-linear-to-r from-fond/90 to-transparent max-sm:w-full max-sm:to-fond/50" />
      <Vedette key={`v${joueur.id}`} joueur={joueur} victoires={victoires.get(joueur.id)} hontes={hontes.get(joueur.id) ?? 0} />

      <div ref={escalier} role="group" aria-label="Choisir un joueur" className="relative z-10 flex items-end gap-1 overflow-x-auto px-3 pt-4 sm:px-6">
        {marches.map((m, i) => {
          const lignes = lignesDe(m);
          return (
          <section key={m.cle} aria-label={`Marche ${m.cle}`} className="flex flex-auto flex-col items-center gap-1.5">
            <div className="flex flex-col items-start gap-1">
              {lignes.map((ligne, n) => (
                <div key={n} className="flex gap-1">
                  {ligne.map((j) => {
                    const choisi = j.id === joueur.id;
                    return (
                      <Link
                        key={j.id}
                        to="/joueurs/$playerId"
                        params={{ playerId: String(j.id) }}
                        // Un appui au doigt simule un survol et prend le focus avant son clic : seuls la souris et le clavier visent ainsi.
                        onPointerEnter={(e) => e.pointerType === "mouse" && setVise(j.id)}
                        onFocus={() => !auDoigt.current && setVise(j.id)}
                        onPointerDown={(e) => {
                          auDoigt.current = e.pointerType !== "mouse";
                        }}
                        // L'appui est devenu un défilement : il n'aura pas de clic.
                        onPointerCancel={() => {
                          auDoigt.current = false;
                        }}
                        // Au doigt : le premier appui montre le joueur, le second ouvre sa fiche.
                        onClick={(e) => {
                          const doigt = auDoigt.current;
                          auDoigt.current = false;
                          if (!doigt || choisi) return;
                          e.preventDefault();
                          setVise(j.id);
                        }}
                        className={cn(
                          "relative h-24 w-[58px] shrink-0 touch-manipulation overflow-hidden rounded-md transition-[translate,filter] duration-300",
                          choisi ? "-translate-y-2.5 ring-3 ring-white" : "brightness-65",
                          recherche && !matchesPlayerOrRole(j, recherche) && "opacity-20",
                        )}
                      >
                        <PortraitJoueur playerId={j.id} prenom={j.prenom} />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black to-transparent px-1 pt-5 pb-1 text-xs font-semibold">{j.prenom}</span>
                      </Link>
                    );
                  })}
                  {n === lignes.length - 1 && m.reste > 0 && (
                    <button
                      type="button"
                      aria-label={`Voir les ${m.reste} autres joueurs`}
                      onClick={() => onReste(m.cle)}
                      className="titre h-24 w-[58px] shrink-0 rounded-md bg-plan2 text-2xl hover:bg-white hover:text-black"
                    >
                      +{m.reste}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className={cn("flex w-full items-center justify-center rounded-t-md", HAUTEURS[i], costTierFond[m.cle], m.cle !== costTier(joueur.currentCost) && "opacity-55")}>
              <span className="titre text-4xl text-black">{m.cle}</span>
            </div>
          </section>
          );
        })}
      </div>
    </>
  );
}

/** Le fond éclaté en un à trois morceaux, un par meilleur champion en custom ; sans custom, la bannière ou le champion de SoloQ. */
function FondDuJoueur({ joueur }: { joueur: Joueur }) {
  const image = { large: true, playerId: joueur.id, prenom: joueur.prenom };
  if (joueur.meilleursChampions.length === 0) return <PortraitJoueur {...image} className="croise object-[50%_18%]" />;
  return (
    <div className="eclats croise">
      {joueur.meilleursChampions.map((champion) => (
        <div key={champion}>
          {/* Une bannière qui montre ce champion garde le skin choisi : sans champion, le portrait la prend. */}
          <PortraitJoueur {...image} champion={joueur.banniereUrl?.includes(`/${champion}_`) ? undefined : champion} className="object-[50%_18%]" />
        </div>
      ))}
    </div>
  );
}

function Vedette({ joueur, victoires, hontes }: { joueur: Joueur; victoires: number | undefined; hontes: number }) {
  const tier = costTier(joueur.currentCost);
  const rang = displayRank(joueur);
  const role = roleDeJeu(joueur.mainRole);
  const evolution = evolutionDuCost(joueur.costEvolution);
  return (
    <section aria-label="Joueur visé" className="relative z-10 flex flex-1 flex-col justify-center gap-5 px-4 py-6 sm:px-10">
      <div className="surgit">
        <p className="flex items-center gap-2 text-lg">
          {role && <IconeRole role={role} className="size-5" />}
          {joueur.riotId}
        </p>
        <h2 className="titre text-[clamp(72px,12vw,180px)] break-words">{joueur.prenom}</h2>
      </div>
      <dl className="surgit flex flex-wrap items-end gap-x-9 gap-y-4">
        <div className="flex items-end gap-3">
          <LogoDuCost tier={tier} className="size-20" />
          <div>
            <dt className="flex items-center gap-2 text-sm text-zinc-300">
              Cost <EtiquettePlacement joueur={joueur} />
            </dt>
            <dd className="titre text-4xl">
              <span className={costTierTexte[tier]}>{tier}</span> • {costText(joueur.currentCost)}
              {evolution && (
                <span
                  aria-label={evolution.label}
                  className={cn("ml-2 text-2xl", evolution.sens === "hausse" ? "text-vert" : "text-rouge")}
                >
                  {evolution.texte}
                </span>
              )}
            </dd>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <RankIcon tier={rang.tier} className="size-14" />
          <div>
            <dt className="text-sm text-zinc-300">SoloQ{rang.isPeak && `, peak${joueur.peakSeason ? ` ${joueur.peakSeason}` : ""}`}</dt>
            <dd className="titre text-4xl">{rankLabel(rang.tier, rang.division, rang.lp)}</dd>
          </div>
        </div>
        {victoires !== undefined && (
          <div>
            <dt className="text-sm text-zinc-300">Victoires</dt>
            <dd className="titre text-4xl">{Math.round(victoires)} %</dd>
          </div>
        )}
        {hontes > 0 && (
          <div>
            <dt className="text-sm text-zinc-300">{GROSSE_MERDE}</dt>
            <dd className="titre flex items-center gap-2 text-4xl">
              <Crottin className="size-8" />
              {hontes}
            </dd>
          </div>
        )}
      </dl>
      <Button asChild size="lg" className="surgit self-start">
        <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.id) }}>
          Ouvrir sa fiche
        </Link>
      </Button>
    </section>
  );
}

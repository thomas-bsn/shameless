import { Link } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { Schemas } from "@/api/client";
import { Crottin, GROSSE_MERDE } from "@/components/grosse-merde";
import { IconeRole, type Role } from "@/components/icones-de-jeu/icone-role";
import { Pagination, puce } from "@/components/pagination";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { LogoDuCost, RankIcon } from "@/components/rank";
import { Input } from "@/components/ui/input";
import { COST_TIERS, costTier } from "@/lib/cost";
import { matchesPlayerOrRole, type PlayerSortKey, type SortDirection, sortPlayers } from "@/lib/players";
import { rankLabel, roleDeJeu, roleLabel } from "@/lib/ranks";
import { averageCost, soloQLevel } from "@/lib/soloq";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Joueur = Schemas["PlayerDto"];

export const JOUEURS_PAR_PAGE = 15;

const COLONNES: { cle: PlayerSortKey; nom: string; dabord: SortDirection }[] = [
  { cle: "joueur", nom: "Joueur", dabord: "asc" },
  { cle: "cost", nom: "Cost", dabord: "desc" },
  { cle: "rang", nom: "Rang SoloQ", dabord: "desc" },
  { cle: "peak", nom: "Peak", dabord: "desc" },
  { cle: "winrate", nom: "Victoires", dabord: "desc" },
  { cle: "honte", nom: GROSSE_MERDE, dabord: "desc" },
];
const ROLES: Role[] = ["Top", "Jungle", "Mid", "Adc", "Support"];


/** Tous les Joueurs en lignes serrées, quinze par page : pour chercher et comparer, là où l'escalier sert à regarder. */
export function ListeDesJoueurs({
  joueurs,
  victoires,
  hontes,
  palierDeDepart = "",
}: {
  joueurs: Joueur[];
  /** Le pourcentage de victoires en customs, par id de Joueur. */
  victoires: ReadonlyMap<number, number>;
  hontes: ReadonlyMap<number, number>;
  palierDeDepart?: string;
}) {
  const [recherche, setRecherche] = useState("");
  const [palier, setPalier] = useState(palierDeDepart);
  const [role, setRole] = useState<Role | "">("");
  const [tri, setTri] = useState<{ cle: PlayerSortKey; sens: SortDirection }>({ cle: "cost", sens: "desc" });

  const vus = useMemo(
    () =>
      sortPlayers(
        joueurs.filter((j) => (!palier || costTier(j.currentCost) === palier) && (!role || roleDeJeu(j.mainRole) === role) && matchesPlayerOrRole(j, recherche)),
        tri.cle,
        tri.sens,
        victoires,
        hontes,
      ),
    [joueurs, palier, role, recherche, tri, victoires, hontes],
  );
  // Changer un filtre ou le tri ramène à la première page.
  const vue = [recherche, palier, role, tri.cle, tri.sens].join("|");
  const [ou, setOu] = useState({ vue, page: 0 });
  const pages = Math.ceil(vus.length / JOUEURS_PAR_PAGE);
  const page = ou.vue === vue ? Math.min(ou.page, Math.max(0, pages - 1)) : 0;
  const debut = page * JOUEURS_PAR_PAGE;
  const tourner = (n: number) => {
    setOu({ vue, page: n });
    window.scrollTo?.(0, 0);
  };
  const trier = (cle: PlayerSortKey, dabord: SortDirection) =>
    setTri((t) => (t.cle === cle ? { cle, sens: t.sens === "asc" ? "desc" : "asc" } : { cle, sens: dabord }));
  const cellule = (cle: PlayerSortKey) => cn(cle === tri.cle ? "font-semibold text-white" : "hidden text-zinc-300 md:table-cell");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Input
          type="search"
          aria-label="Chercher un joueur"
          placeholder="Nom, RiotId ou rôle"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="w-full sm:w-56"
        />
        <div role="group" aria-label="Filtrer par cost" className="flex gap-1">
          {COST_TIERS.map((t) => (
            <button key={t} type="button" aria-pressed={palier === t} onClick={() => setPalier(palier === t ? "" : t)} className={puce(palier === t)}>
              <LogoDuCost tier={t} className="mr-1 size-6 max-sm:hidden" />
              <span className={cn("titre text-2xl", palier !== t && costTierTexte[t])}>{t}</span>
            </button>
          ))}
        </div>
        <div role="group" aria-label="Filtrer par rôle" className="flex gap-1">
          {ROLES.map((r) => (
            <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(role === r ? "" : r)} className={puce(role === r)}>
              <IconeRole role={r} className="size-5" />
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 md:hidden">
          Trier par
          <select
            className="champ-saisie"
            value={tri.cle}
            onChange={(e) => {
              const colonne = COLONNES.find((c) => c.cle === e.target.value)!;
              setTri({ cle: colonne.cle, sens: colonne.dabord });
            }}
          >
            {COLONNES.map((c) => (
              <option key={c.cle} value={c.cle}>
                {c.nom}
              </option>
            ))}
          </select>
        </label>
        <p role="status" className="text-doux">
          {pages > 1 ? `${debut + 1} à ${Math.min(debut + JOUEURS_PAR_PAGE, vus.length)} sur ${vus.length}` : `${vus.length} sur ${joueurs.length}`}
          <Niveau joueurs={joueurs} tri={tri.cle} />
        </p>
      </div>
      {vus.length === 0 ? (
        <p className="text-doux">{joueurs.length === 0 ? "Aucun joueur pour l'instant." : "Aucun joueur ne correspond."}</p>
      ) : (
        <table className="w-full border-separate border-spacing-y-1 text-left">
          <thead className="sticky top-16 z-10 hidden bg-fond md:table-header-group">
            <tr>
              <th className="w-12 py-2 pl-3 font-normal text-doux">#</th>
              {COLONNES.map(({ cle, nom, dabord }) => {
                const actif = cle === tri.cle;
                const Fleche = tri.sens === "asc" ? ArrowUpIcon : ArrowDownIcon;
                return (
                  <th key={cle} aria-sort={actif ? (tri.sens === "asc" ? "ascending" : "descending") : undefined} className="font-normal">
                    <button
                      type="button"
                      onClick={() => trier(cle, dabord)}
                      className={cn("inline-flex min-h-11 items-center gap-1", actif ? "font-semibold text-white" : "text-doux hover:text-white")}
                    >
                      {nom}
                      {actif && <Fleche aria-hidden className="size-4" />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {vus.slice(debut, debut + JOUEURS_PAR_PAGE).map((j, i) => {
              const tier = costTier(j.currentCost);
              const poste = roleDeJeu(j.mainRole);
              const gagnees = victoires.get(j.id);
              const honte = hontes.get(j.id) ?? 0;
              return (
                <tr key={j.id} className="relative bg-plan hover:bg-plan2">
                  <td className="chiffre w-12 rounded-l-lg pl-3 text-doux">{debut + i + 1}</td>
                  <td className="py-1.5">
                    {/* Le lien couvre toute la ligne. */}
                    <Link to="/joueurs/$playerId" params={{ playerId: String(j.id) }} className="flex items-center gap-3 after:absolute after:inset-0">
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-md">
                        <PortraitJoueur playerId={j.id} prenom={j.prenom} />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold">{j.prenom}</span>
                        <span className="truncate text-xs text-doux">{j.riotId}</span>
                      </span>
                      {poste && (
                        <span title={roleLabel(j.mainRole) ?? undefined}>
                          <IconeRole role={poste} className="size-5" />
                        </span>
                      )}
                    </Link>
                  </td>
                  <td className={cellule("cost")}>
                    <span className="flex items-center gap-2">
                      <LogoDuCost tier={tier} className="size-9" />
                      <span className={cn("titre w-7 text-2xl", costTierTexte[tier])}>{tier}</span>
                      <span className="chiffre">{Number(j.currentCost.toFixed(1))}</span>
                    </span>
                  </td>
                  <td className={cellule("rang")}>
                    <Rang tier={j.rankTier} texte={rankLabel(j.rankTier, j.rankDivision, j.lp)} />
                  </td>
                  <td className={cellule("peak")}>
                    {j.peakTier ? <Rang tier={j.peakTier} texte={rankLabel(j.peakTier, j.peakDivision, null)} /> : <span className="text-doux">non renseigné</span>}
                  </td>
                  <td className={cn("chiffre", cellule("winrate"))}>{gagnees === undefined ? "–" : `${Math.round(gagnees)} %`}</td>
                  <td className={cn("chiffre rounded-r-lg", cellule("honte"))}>
                    <span className="flex items-center gap-2">
                      {honte > 0 && <Crottin className="size-5" />}
                      {honte}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Pagination page={page} pages={pages} onPage={tourner} />
    </div>
  );
}

const Rang = ({ tier, texte }: { tier: string | null; texte: ReactNode }) => (
  <span className="flex items-center gap-2">
    <RankIcon tier={tier} className="size-7" />
    {texte}
  </span>
);

/** Le niveau du groupe, pour la colonne triée : le cost moyen, ou les rangs médian et moyen. */
function Niveau({ joueurs, tri }: { joueurs: Joueur[]; tri: PlayerSortKey }) {
  if (tri === "cost") {
    const moyenne = averageCost(joueurs);
    return moyenne === null ? null : <>, cost moyen {moyenne.toFixed(1)}</>;
  }
  const niveau = tri === "rang" ? soloQLevel(joueurs) : null;
  if (!niveau) return null;
  const dire = ({ tier, division, lp }: typeof niveau.median) => rankLabel(tier, division, lp);
  return (
    <>
      , médiane {dire(niveau.median)}, moyenne {dire(niveau.average)}
    </>
  );
}

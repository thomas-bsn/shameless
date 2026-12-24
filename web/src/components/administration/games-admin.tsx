import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { IconeChampion } from "@/components/icones-de-jeu/icones-catalogue";
import { ModifierGameDialog } from "@/components/modifier-game/modifier-game-dialog";
import { Pagination } from "@/components/pagination";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Seg } from "@/components/seg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normaliser } from "@/lib/champs-corrigeables";
import { dateHeureLabel, dateLabel } from "@/lib/dates";
import { dureeLabel, trierParRole } from "@/lib/game";
import { type Month, monthLabel, shiftMonth } from "@/lib/history";
import { cn } from "@/lib/utils";

type Game = Schemas["GameHistoryResponse"];

const PAR_PAGE = 15;

const currentMonth = (): Month => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
};

/** Tout ce qui permet de retrouver une game : numéro, série, date, joueurs et champions. */
const texteDe = (g: Game) =>
  normaliser(
    [`#${g.id}`, g.seriesId && `série ${g.seriesId}`, dateHeureLabel(g.playedAt), ...[...g.teamA, ...g.teamB].flatMap((p) => [p.prenom, p.championId])]
      .filter(Boolean)
      .join(" "),
  );

/** L'onglet Games : les games terminées d'un mois, à corriger ou supprimer (ADR 0009). */
export function GamesAdmin() {
  const [mois, setMois] = useState<Month>(currentMonth);
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<"toutes" | "corrigees">("toutes");
  const [pageChoisie, setPage] = useState(0);
  const maintenant = currentMonth();
  const suivant = shiftMonth(mois, 1);
  const aSuivant = suivant.year * 12 + suivant.month <= maintenant.year * 12 + maintenant.month;
  const historique = $api.useQuery("get", "/games/history/{year}/{month}", {
    params: { path: { year: mois.year, month: mois.month } },
  });

  const games = (historique.data?.games ?? [])
    .flatMap((s) => s.games)
    .filter((g) => g.winner === "A" || g.winner === "B")
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
  const vues = games.filter((g) => {
    if (filtre === "corrigees" && !g.modifieeParAdminLe) return false;
    const texte = texteDe(g);
    return mots.every((m) => texte.includes(m));
  });
  const pages = Math.ceil(vues.length / PAR_PAGE);
  const page = Math.max(0, Math.min(pageChoisie, pages - 1));
  const allerAuMois = (m: Month) => {
    setMois(m);
    setPage(0);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Mois" className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Mois précédent" onClick={() => allerAuMois(shiftMonth(mois, -1))}>
            <ChevronLeftIcon />
          </Button>
          <span className="titre min-w-44 text-center text-3xl">{monthLabel(mois)}</span>
          <Button variant="outline" size="icon" aria-label="Mois suivant" disabled={!aSuivant} onClick={() => allerAuMois(suivant)}>
            <ChevronRightIcon />
          </Button>
        </nav>
        <label className="relative flex-1 basis-64">
          <SearchIcon aria-hidden className="absolute top-3 left-3.5 size-5 text-doux" />
          <Input
            type="search"
            aria-label="Chercher une game"
            placeholder="Joueur, champion, date, série, numéro"
            value={recherche}
            onChange={(e) => {
              setRecherche(e.target.value);
              setPage(0);
            }}
            className="pl-11"
          />
        </label>
        <Seg
          label="Filtrer"
          valeur={filtre}
          onChange={(v) => {
            setFiltre(v);
            setPage(0);
          }}
          options={[
            ["toutes", "Toutes"],
            ["corrigees", "Corrigées"],
          ]}
        />
      </div>
      {historique.isPending ? (
        <LoadingRows />
      ) : historique.isError ? (
        <ErrorAlert error={historique.error} />
      ) : games.length === 0 ? (
        <p className="rounded-xl bg-plan p-6 text-doux">Aucune game terminée ce mois-ci.</p>
      ) : vues.length === 0 ? (
        <p className="rounded-xl bg-plan p-6 text-doux">Aucune game ne correspond.</p>
      ) : (
        <>
          <p role="status" className="text-sm text-doux">
            {vues.length} game{vues.length > 1 && "s"}
          </p>
          <ul className="flex flex-col gap-1.5">
            {vues.slice(page * PAR_PAGE, (page + 1) * PAR_PAGE).map((g) => (
              <li key={g.id}>
                <LigneDeGame game={g} onOuvrir={() => setOuverte(g.id)} />
              </li>
            ))}
          </ul>
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}
      {ouverte !== null && <ModifierGameDialog gameId={ouverte} onFermer={() => setOuverte(null)} />}
    </div>
  );
}

/** Une game : sa date, les dix champions, l'équipe gagnante soulignée ; toute la ligne ouvre la correction. */
function LigneDeGame({ game: g, onOuvrir }: { game: Game; onOuvrir: () => void }) {
  return (
    <div className="group relative flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-plan px-4 py-2.5 hover:bg-plan2">
      <button type="button" aria-label={`Ouvrir la game #${g.id}`} onClick={onOuvrir} className="absolute inset-0 rounded-xl" />
      <span className="chiffre w-12 text-sm text-doux">#{g.id}</span>
      <span className="w-44">
        <span className="block font-semibold first-letter:uppercase">{dateHeureLabel(g.playedAt)}</span>
        {g.seriesId !== null && <span className="text-sm text-doux">Série {g.seriesId}</span>}
      </span>
      {(["A", "B"] as const).map((equipe) => (
        <span
          key={equipe}
          title={g.winner === equipe ? `Équipe ${equipe}, gagnante` : `Équipe ${equipe}`}
          className={cn("flex gap-1 border-b-3 pb-1", g.winner === equipe ? "border-vert" : "border-transparent opacity-45")}
        >
          {trierParRole(equipe === "A" ? g.teamA : g.teamB).map((p) => (
            <IconeChampion key={p.playerId} championId={p.championId} className="size-8" />
          ))}
        </span>
      ))}
      <span className="sr-only">Victoire de l'Équipe {g.winner}</span>
      {g.match?.durationSeconds != null && <span className="chiffre text-sm text-doux">{dureeLabel(g.match.durationSeconds)}</span>}
      <span className="ml-auto flex items-center gap-3">
        {g.modifieeParAdminLe && <span className="text-sm text-or">modifiée par un admin le {dateLabel(g.modifieeParAdminLe)}</span>}
        <ChevronRightIcon aria-hidden className="size-5 text-doux transition-transform group-hover:translate-x-1" />
      </span>
    </div>
  );
}

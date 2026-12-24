import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { EmblemeDeRang } from "@/components/emblemes-de-rang";
import { ErrorAlert } from "@/components/query-state";
import { Seg } from "@/components/seg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isMasterPlus, SOLOQ_TIERS, tierName } from "@/lib/ranks";
import { cn } from "@/lib/utils";

export type Peak = Pick<Schemas["UpdatePeakRequest"], "peakTier" | "peakDivision" | "peakSeason" | "peakLp">;

/** Du plus bas au plus haut, comme les barres de cost. */
const TIERS = SOLOQ_TIERS.filter((t) => t !== "UNRANKED").reverse();
const DIVISIONS = [["4", "IV"], ["3", "III"], ["2", "II"], ["1", "I"]] as const;

/**
 * Choix d'un peak : rang (tier, division, LP) et saison, de S24 à la saison courante (l'API fournit la liste).
 * Aucune vérification du rang. Réutilisé par l'Administration et par le Profil.
 */
export function SelecteurDePeak({
  initial,
  onValider,
  onAnnuler,
  enCours = false,
  erreur,
}: {
  initial?: Peak | null;
  onValider: (peak: Peak) => void;
  onAnnuler?: () => void;
  enCours?: boolean;
  erreur?: unknown;
}) {
  const saisons = $api.useQuery("get", "/players/peak/saisons");
  const [tier, setTier] = useState(initial?.peakTier && initial.peakTier !== "UNRANKED" ? initial.peakTier : "DIAMOND");
  const [division, setDivision] = useState(initial?.peakDivision ?? 1);
  const [lp, setLp] = useState(initial?.peakLp ?? 0);
  const [saisonChoisie, setSaisonChoisie] = useState<string | null>(initial?.peakSeason ?? null);

  if (saisons.isError) return <ErrorAlert error={saisons.error} />;
  if (saisons.isPending) return <span className="text-muted-foreground">…</span>;

  const saison = saisonChoisie ?? saisons.data.courante;

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Tier du peak" className="grid grid-cols-[repeat(auto-fill,minmax(78px,1fr))] gap-1">
        {TIERS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === tier}
            onClick={() => setTier(t)}
            className={cn(
              "group flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-xs transition",
              t === tier ? "bg-plan2 font-semibold ring-2 ring-white" : "text-doux hover:bg-plan2 hover:text-white",
            )}
          >
            <span aria-hidden>
              <EmblemeDeRang tier={t} className={cn("size-12 transition", t !== tier && "opacity-55 group-hover:opacity-100")} />
            </span>
            {tierName(t)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {!isMasterPlus(tier) && <Seg label="Division du peak" options={DIVISIONS} valeur={String(division) as "1" | "2" | "3" | "4"} onChange={(d) => setDivision(Number(d))} />}
        <label className="flex items-center gap-2">
          <Input aria-label="LP du peak" type="number" min={0} className="w-24" value={lp} onChange={(e) => setLp(Number(e.target.value))} />
          LP
        </label>
        <Seg label="Saison du peak" options={saisons.data.saisons.map((x) => [x, x] as const)} valeur={saison} onChange={setSaisonChoisie} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={enCours}
          onClick={() =>
            onValider({ peakTier: tier, peakDivision: isMasterPlus(tier) ? null : division, peakSeason: saison, peakLp: lp })
          }
        >
          Enregistrer le peak
        </Button>
        {onAnnuler && (
          <Button variant="ghost" onClick={onAnnuler}>
            Annuler
          </Button>
        )}
      </div>
      {erreur != null && <ErrorAlert error={erreur} />}
    </div>
  );
}

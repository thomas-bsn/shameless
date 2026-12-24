import { GROSSE_MERDE } from "@/components/grosse-merde";
import { cn } from "@/lib/utils";

export type Titre = "MVP" | "ACE" | "DOFD";

const DESCRIPTIONS: Record<Titre, string> = {
  MVP: "Meilleure note de l'équipe gagnante",
  ACE: "Meilleure note de l'équipe perdante",
  DOFD: "Le pire joueur de la game, élu par vote",
};

const COULEURS: Record<Titre, string> = {
  MVP: "bg-or text-black",
  ACE: "bg-white text-black",
  DOFD: "bg-crottin text-black",
};

/** Le badge MVP (meilleure note de l'équipe gagnante), ACE (équipe perdante) ou LA GROSSE MERDE (votes clos). */
export function BadgeDeTitre({ titre, className }: { titre: Titre; className?: string }) {
  return (
    <span
      title={DESCRIPTIONS[titre]}
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded px-1.5 text-xs font-bold whitespace-nowrap",
        COULEURS[titre],
        className,
      )}
    >
      {titre === "DOFD" ? GROSSE_MERDE : titre}
    </span>
  );
}

import { ChartLineIcon, ChartNoAxesColumnIcon, GemIcon, ListOrderedIcon, type LucideIcon, RouteIcon, SwordsIcon, TargetIcon } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

const ONGLETS: { valeur: string; nom: string; Icone: LucideIcon; bientot?: boolean }[] = [
  { valeur: "general", nom: "Scores", Icone: ListOrderedIcon },
  { valeur: "duels", nom: "Face à face", Icone: SwordsIcon },
  { valeur: "cibles", nom: "Performance", Icone: TargetIcon },
  { valeur: "courbes", nom: "Courbes", Icone: ChartLineIcon },
  { valeur: "details", nom: "Détails", Icone: ChartNoAxesColumnIcon },
  { valeur: "runes", nom: "Runes", Icone: GemIcon },
  { valeur: "trajets", nom: "Trajets", Icone: RouteIcon, bientot: true },
];

/** La barre d'onglets d'une game, collée sous l'en-tête du site quand on descend. À mettre dans un composant Tabs. */
export function BarreDOngletsGame() {
  return (
    <TabsList className="sticky top-16 z-20 w-full flex-nowrap overflow-x-auto bg-fond py-2 [scrollbar-width:none]">
      {ONGLETS.map(({ valeur, nom, Icone, bientot }) => (
        <TabsTrigger key={valeur} value={valeur} className="shrink-0">
          <Icone aria-hidden="true" className="size-4.5" />
          {nom}
          {bientot && <span className="rounded bg-or px-1.5 text-xs leading-5 font-bold text-black">Bientôt</span>}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

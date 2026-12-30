import { ChartLineIcon, ChartNoAxesColumnIcon, FlameIcon, GemIcon, ListOrderedIcon, type LucideIcon, RouteIcon, SwordsIcon, TargetIcon } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

const ONGLETS: { valeur: string; nom: string; Icone: LucideIcon }[] = [
  { valeur: "general", nom: "Scores", Icone: ListOrderedIcon },
  { valeur: "duels", nom: "Face à face", Icone: SwordsIcon },
  { valeur: "cibles", nom: "Performance", Icone: TargetIcon },
  { valeur: "courbes", nom: "Courbes", Icone: ChartLineIcon },
  { valeur: "details", nom: "Détails", Icone: ChartNoAxesColumnIcon },
  { valeur: "runes", nom: "Runes", Icone: GemIcon },
  { valeur: "replay", nom: "Replay 3D", Icone: RouteIcon },
  { valeur: "heatmap", nom: "Heatmap", Icone: FlameIcon },
];

/**
 * La barre d'onglets d'une game, collée sous l'en-tête du site quand on descend. À mettre dans un composant Tabs. Sur une
 * tablette, les icônes laissent la place aux noms ; sur un téléphone, la barre défile.
 */
export function BarreDOngletsGame() {
  return (
    <TabsList className="barre-de-game sticky top-16 z-20 w-full flex-nowrap overflow-x-auto bg-fond py-2 [scrollbar-width:none]">
      {ONGLETS.map(({ valeur, nom, Icone }) => (
        <TabsTrigger key={valeur} value={valeur} className="shrink-0 grow md:max-lg:px-2.5">
          <Icone aria-hidden="true" className="size-4.5 md:max-lg:hidden" />
          {nom}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

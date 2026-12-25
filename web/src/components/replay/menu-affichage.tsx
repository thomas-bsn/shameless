import { MoonIcon, SlidersHorizontalIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { type Affichage, changerAffichage } from "@/lib/affichage-du-replay";
import { cn } from "@/lib/utils";

const CHOIX = [
  ["equipes", "Équipes"],
  ["stats", "Stats des joueurs"],
  ["frise", "Frise des moments"],
  ["annonces", "Annonces"],
  ["vignette", "Vignette « ailleurs »"],
  ["trainees", "Traînées"],
  ["teleportations", "Téléportations"],
  ["noms", "Noms sur la carte"],
  ["buissons", "Buissons"],
] as const;

/** Le jour ou la nuit, et ce qu'on veut voir du replay. */
export function MenuAffichage({ affichage, className }: { affichage: Affichage; className?: string }) {
  return (
    <div className={cn("flex gap-1", className)}>
      <Button variant="outline" size="icon-sm" className="max-sm:size-10" aria-label={affichage.jour ? "Passer à la nuit" : "Passer au jour"} title={affichage.jour ? "Nuit" : "Jour"} onClick={() => changerAffichage({ jour: !affichage.jour })}>
        {affichage.jour ? <MoonIcon /> : <SunIcon />}
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="max-sm:size-10 max-sm:p-0 sm:min-h-8" aria-label="Affichage">
            <SlidersHorizontalIcon />
            <span className="max-sm:hidden">Affichage</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-(--radix-dropdown-menu-content-available-height) w-60 overflow-y-auto">
          {CHOIX.map(([cle, nom]) => (
            <DropdownMenuCheckboxItem key={cle} checked={affichage[cle]} onCheckedChange={(coche) => changerAffichage({ [cle]: coche })} className="min-h-10">
              {nom}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => changerAffichage({ carteSeule: true })}>Carte seule</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

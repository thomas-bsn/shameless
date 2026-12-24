import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { normaliser } from "@/lib/champs-corrigeables";
import { cn } from "@/lib/utils";
import type { EntreeDuCatalogue } from "./use-catalogue";

/** Le choix d'un champion, d'un objet, d'un sort ou d'une rune par son image et son nom. */
export function ChoisirUneEntree({
  titre,
  entrees,
  avecVide,
  actuel,
  onChoisir,
  onFermer,
}: {
  titre: string;
  entrees: EntreeDuCatalogue[];
  /** Une case vide est permise (0 dans l'API). */
  avecVide: boolean;
  actuel: string;
  onChoisir: (id: string) => void;
  onFermer: () => void;
}) {
  const [recherche, setRecherche] = useState("");
  const terme = normaliser(recherche.trim());
  const visibles = entrees.filter((e) => normaliser(e.name).includes(terme));

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && onFermer()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription className="sr-only">Cherche par nom, puis clique sur l'image.</DialogDescription>
        </DialogHeader>
        <Input
          type="search"
          autoFocus
          aria-label="Chercher par nom"
          placeholder="Chercher par nom"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && visibles[0] && onChoisir(visibles[0].id)}
        />
        <div className="grid h-[50vh] auto-rows-max grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5 overflow-y-auto p-1">
          {avecVide && !terme && <Choix nom="Vide" choisi={actuel === "0"} onClick={() => onChoisir("0")} />}
          {visibles.map((e) => (
            <Choix key={e.id} nom={e.name} image={e.iconUrl} choisi={e.id === actuel} onClick={() => onChoisir(e.id)} />
          ))}
          {visibles.length === 0 && <p className="col-span-full text-doux">Rien à ce nom.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Choix({ nom, image, choisi, onClick }: { nom: string; image?: string; choisi: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={choisi}
      onClick={onClick}
      className={cn("flex flex-col items-center gap-1.5 rounded-lg p-2 text-center text-xs leading-tight hover:bg-plan2", choisi && "ring-2 ring-white")}
    >
      {image ? (
        <img src={image} alt="" loading="lazy" className="size-12 rounded-md object-cover object-top" />
      ) : (
        <span className="flex size-12 items-center justify-center rounded-md bg-fond text-doux">–</span>
      )}
      {nom}
    </button>
  );
}

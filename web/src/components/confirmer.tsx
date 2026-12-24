import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** La fenêtre qui précède une action sans retour : ce qui va se passer, puis un bouton rouge qui dit ce qu'il fait. */
export function Confirmer({
  titre,
  texte,
  bouton,
  onOui,
  onNon,
}: {
  titre: string;
  texte: ReactNode;
  bouton: string;
  onOui: () => void;
  onNon: () => void;
}) {
  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && onNon()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>{texte}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onNon}>
            Annuler
          </Button>
          <Button variant="destructive" onClick={onOui}>
            {bouton}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

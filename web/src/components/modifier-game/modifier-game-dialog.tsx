import { FileUpIcon, SwordsIcon, Trash2Icon, TrophyIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { $api } from "@/api/client";
import { Confirmer } from "@/components/confirmer";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dateHeureLabel, dateLabel } from "@/lib/dates";
import { OngletComposition } from "./onglet-composition";
import { OngletRapport } from "./onglet-rapport";
import { OngletStats } from "./onglet-stats";
import { OngletResultat } from "./onglet-resultat";
import { OngletSupprimer } from "./onglet-supprimer";

/**
 * La fenêtre « Modifier la game » (maquette A) : Résultat, Composition, Stats, Rapport et Supprimer.
 * Une correction se pose par-dessus les données du Companion et s'annule ; seule la suppression est définitive.
 */
export function ModifierGameDialog({ gameId, onFermer, onSupprimee }: { gameId: number; onFermer: () => void; onSupprimee?: () => void }) {
  const game = $api.useQuery("get", "/games/{id}", { params: { path: { id: gameId } } });
  const [onglet, setOnglet] = useState("resultat");
  // Des stats saisies et pas enregistrées : on demande avant de les perdre.
  const [sale, setSale] = useState(false);
  const [quitter, setQuitter] = useState<{ vers: () => void } | null>(null);
  const partir = (vers: () => void) => (sale ? setQuitter({ vers }) : vers());
  const fermer = () => partir(onFermer);

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && fermer()}>
      <DialogContent className="gap-5 sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>Modifier la game #{gameId}</DialogTitle>
          <DialogDescription>
            {game.data
              ? [
                  game.data.winner ? `Équipe ${game.data.winner} gagne` : "Sans vainqueur",
                  `jouée le ${dateHeureLabel(game.data.playedAt)}`,
                  game.data.modifieeParAdminLe ? `modifiée par un admin le ${dateLabel(game.data.modifieeParAdminLe)}` : null,
                ]
                  .filter(Boolean)
                  .join(", ")
              : "Corriger les données de la game."}
          </DialogDescription>
        </DialogHeader>
        {game.isPending ? (
          <LoadingRows />
        ) : game.isError ? (
          <ErrorAlert error={game.error} />
        ) : (
          <Tabs value={onglet} onValueChange={(suivant) => partir(() => setOnglet(suivant))}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="resultat" className="flex-none">
                <TrophyIcon aria-hidden className="size-4.5" />
                Résultat
              </TabsTrigger>
              <TabsTrigger value="composition" className="flex-none">
                <UsersIcon aria-hidden className="size-4.5" />
                Composition
              </TabsTrigger>
              <TabsTrigger value="stats" className="flex-none">
                <SwordsIcon aria-hidden className="size-4.5" />
                Stats
              </TabsTrigger>
              <TabsTrigger value="rapport" className="flex-none">
                <FileUpIcon aria-hidden className="size-4.5" />
                Rapport
              </TabsTrigger>
              <TabsTrigger value="supprimer" className="flex-none text-rouge sm:ml-auto">
                <Trash2Icon aria-hidden className="size-4.5" />
                Supprimer
              </TabsTrigger>
            </TabsList>
            <TabsContent value="resultat" className="pt-2">
              <OngletResultat game={game.data} onFermer={onFermer} />
            </TabsContent>
            <TabsContent value="composition" className="pt-2">
              <OngletComposition game={game.data} onFermer={onFermer} />
            </TabsContent>
            <TabsContent value="stats" className="pt-2">
              <OngletStats game={game.data} onFermer={fermer} onSale={setSale} />
            </TabsContent>
            <TabsContent value="rapport" className="pt-2">
              <OngletRapport gameId={gameId} onFermer={onFermer} />
            </TabsContent>
            <TabsContent value="supprimer" className="pt-2">
              <OngletSupprimer
                game={game.data}
                onFermer={onFermer}
                onSupprimee={() => {
                  onFermer();
                  onSupprimee?.();
                }}
              />
            </TabsContent>
          </Tabs>
        )}
        {quitter && (
          <Confirmer
            titre="Quitter sans enregistrer ?"
            texte="Les stats que tu viens de changer seront perdues."
            bouton="Quitter"
            onNon={() => setQuitter(null)}
            onOui={() => {
              setQuitter(null);
              quitter.vers();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

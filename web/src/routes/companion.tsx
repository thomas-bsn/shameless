import { createFileRoute } from "@tanstack/react-router";
import { DownloadIcon } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { splashUrl } from "@/lib/images-de-champion";
import { LIEN_DU_COMPANION } from "@/lib/liens";

/** Page publique : on y arrive aussi depuis l'aide, sans session. */
export const Route = createFileRoute("/companion")({ component: PageCompanion });

/** Les états de l'app, avec ses textes et ses illustrations (companion/…/FenetreViewModel.cs). */
const ETATS = [
  { cle: "connexion", titre: "Connecte-toi", texte: "Une seule fois. Après, tu lances juste LoL.", image: splashUrl("Veigar", 8) },
  { cle: "attente", titre: "J'attends ta série", texte: "Dès qu'elle est lancée sur le site, je la trouve.", image: splashUrl("Blitzcrank", 11) },
  { cle: "pret", titre: "Prêt", texte: "Lance la game normalement.", image: splashUrl("Blitzcrank", 11) },
  { cle: "game", titre: "En game", texte: "Laisse le Companion ouvert jusqu'à l'écran des stats.", image: splashUrl("Ezreal", 9) },
  { cle: "envoi", titre: "Envoi…", texte: "La game est finie, les stats partent vers le site.", image: splashUrl("Sona", 6) },
  { cle: "fini", titre: "Envoyé", texte: "Les stats sont sur le site. Prêt pour la suivante.", image: splashUrl("Ahri", 7) },
] as const;
const RYTHME_MS = 2600;

function PageCompanion() {
  const [n, setN] = useState(0);
  const [telecharge, setTelecharge] = useState(false);
  const objet = useRef<HTMLDivElement>(null);
  const etat = ETATS[n]!;
  const surWindows = /Windows/.test(navigator.userAgent);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const minuteur = setInterval(() => setN((v) => (v + 1) % ETATS.length), RYTHME_MS);
    return () => clearInterval(minuteur);
  }, []);

  const tourner = (e: PointerEvent) => {
    objet.current?.style.setProperty("--ry", `${(e.clientX / window.innerWidth - 0.5) * 30}deg`);
    objet.current?.style.setProperty("--rx", `${(0.5 - e.clientY / window.innerHeight) * 22}deg`);
  };

  return (
    <div className="objet" onPointerMove={tourner}>
      <img key={etat.image} src={etat.image} alt="" className="fond" />
      <div className="voile" />
      <h1 className="titre geant">Companion</h1>
      <div className="plateau">
        <div ref={objet} role="img" aria-label="La fenêtre du Companion" className="fenetre" data-etat={etat.cle}>
          <div className="illustration">
            <img key={etat.image} src={etat.image} alt="" />
          </div>
          <div className="textes">
            <span key={etat.cle} className="titre">
              {etat.cle !== "connexion" && <i />}
              {etat.titre}
            </span>
            <p>{etat.texte}</p>
            {etat.cle === "connexion" && <b className="discord">Se connecter avec Discord</b>}
          </div>
          <div className="jauge" />
        </div>
      </div>
      <div className="bas">
        <p>Il lit les stats de ta custom dans LoL et les envoie sur Shameless. Un seul joueur de la game l'installe, se connecte une fois avec Discord, et c'est tout.</p>
        <div>
          <Button size="lg" asChild>
            <a href={LIEN_DU_COMPANION} onClick={() => setTelecharge(true)}>
              <DownloadIcon />
              Télécharger pour Windows
            </a>
          </Button>
          <p className="note">{surWindows ? "Windows 10 ou 11, 48 Mo, gratuit" : "Il ne marche que sur Windows : ouvre cette page sur le PC où tu joues."}</p>
        </div>
      </div>
      <Dialog open={telecharge} onOpenChange={setTelecharge}>
        <DialogContent className="sm:max-w-5xl">
          <AvertissementDeWindows onFini={() => setTelecharge(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** L'app n'est pas signée : Windows la bloque, et le bouton pour passer est caché. On montre où cliquer. */
function AvertissementDeWindows({ onFini }: { onFini: () => void }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="grid items-center gap-8 md:grid-cols-2 md:p-4">
      <div aria-live="polite">
        <DialogTitle className="text-6xl">{ouvert ? "Puis « Exécuter quand même »" : "Windows va râler, c'est normal"}</DialogTitle>
        <DialogDescription className="mt-4 text-lg text-zinc-300">
          {ouvert
            ? "Le Companion s'ouvre. Il ne reste qu'à te connecter avec Discord, une seule fois."
            : "Ouvre le fichier téléchargé, puis clique sur « Informations complémentaires ». L'app n'est pas signée, c'est tout."}
        </DialogDescription>
      </div>
      <div className="ecran-windows">
        <p className="text-2xl">Windows a protégé votre ordinateur</p>
        <p className="mt-4">Microsoft Defender SmartScreen a empêché le démarrage d'une application non reconnue.</p>
        {ouvert ? (
          <p className="mt-4">
            Application : shameless-companion.exe
            <br />
            Éditeur : Éditeur inconnu
          </p>
        ) : (
          <button type="button" className="vise mt-4 self-start underline" onClick={() => setOuvert(true)}>
            Informations complémentaires
          </button>
        )}
        <div className="mt-auto flex flex-wrap justify-end gap-3 pt-8">
          {ouvert && (
            <button type="button" className="vise bouton" onClick={onFini}>
              Exécuter quand même
            </button>
          )}
          <span aria-hidden className="bouton">
            Ne pas exécuter
          </span>
        </div>
      </div>
    </div>
  );
}

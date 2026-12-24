import { Link } from "@tanstack/react-router";
import { CircleHelpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { splashUrl } from "@/lib/images-de-champion";
import { loginUrl } from "@/lib/session";

const LAMES = ["Yasuo", "Jinx", "Thresh", "Ahri", "Sejuani"];

export function BoutonDiscord({ retour, court = false }: { retour: string; court?: boolean }) {
  return (
    <Button asChild size={court ? "default" : "lg"} className="bg-discord text-[#fff] hover:brightness-110">
      <a href={loginUrl(retour)}>
        <img src="/logos/discord.svg" alt="" className={court ? "size-6" : "size-7"} />
        {court ? "Se connecter" : "Se connecter avec Discord"}
      </a>
    </Button>
  );
}

/** L'accueil sans compte : aucun nom de Joueur avant la connexion. `retour` : la page demandée, ouverte ensuite. */
export function AccueilVisiteur({ retour }: { retour: string }) {
  return (
    <div className="scene relative flex min-h-screen items-end overflow-hidden">
      <div aria-hidden className="mur">
        {LAMES.map((champion) => (
          <span key={champion}>
            <img src={splashUrl(champion)} alt="" />
          </span>
        ))}
      </div>
      <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/55 to-fond/10" />
      <Link to="/tutoriel" className="absolute top-3 right-4 flex min-h-11 items-center gap-2 font-medium hover:underline">
        <CircleHelpIcon className="size-5" />
        Comment ça marche
      </Link>
      <div className="relative mx-auto w-full max-w-7xl px-4 pt-24 pb-24 sm:px-6">
        <h1 className="titre text-[clamp(72px,14vw,210px)]">Shameless</h1>
        <p className="mt-3 mb-6 text-xl">Les customs 5v5 entre potes.</p>
        <BoutonDiscord retour={retour} />
        <p className="mt-4 max-w-md text-zinc-300">
          Réservé aux membres du serveur Discord. On lit seulement ton pseudo, ta photo et la liste de tes serveurs.
        </p>
      </div>
    </div>
  );
}

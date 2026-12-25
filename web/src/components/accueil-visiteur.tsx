import { Link } from "@tanstack/react-router";
import { CircleHelpIcon } from "lucide-react";
import { MurDeDraft } from "@/components/mur-de-draft";
import { Poudreuse } from "@/components/noel";
import { Lanternes } from "@/components/ramadan";
import { Button } from "@/components/ui/button";
import { estNoel, estRamadan } from "@/lib/images-de-champion";
import { loginUrl } from "@/lib/session";

export function BoutonDiscord({ retour, court = false }: { retour: string; court?: boolean }) {
  return (
    <Button asChild size={court ? "default" : "lg"} className="bg-discord text-[#fff] hover:brightness-110">
      <a href={loginUrl(retour)}>
        <img src="/logos/discord.svg" alt="" className={court ? "size-6" : "size-7"} />
        {court ? <span className="max-sm:sr-only">Se connecter</span> : "Se connecter avec Discord"}
      </a>
    </Button>
  );
}

/** L'accueil sans compte : aucun nom de Joueur avant la connexion. `retour` : la page demandée, ouverte ensuite. */
export function AccueilVisiteur({ retour }: { retour: string }) {
  return (
    <div className="scene relative flex min-h-screen items-end overflow-hidden">
      <MurDeDraft />
      {estNoel() && <Poudreuse />}
      <div className="absolute inset-0 bg-linear-to-t from-fond from-25% to-transparent sm:bg-linear-to-r sm:from-20% sm:via-fond/70 sm:via-48% sm:to-75%" />
      {estRamadan() && <Lanternes />}
      <Link to="/tutoriel" className="absolute top-3 right-4 flex min-h-11 items-center gap-2 font-medium hover:underline">
        <CircleHelpIcon className="size-5" />
        Comment ça marche
      </Link>
      <div className="relative surgit w-full px-4 pt-24 pb-16 sm:px-[5vw]">
        <h1 data-neige className="titre text-[clamp(88px,16vw,300px)]">Shameless</h1>
        <p className="mt-3 mb-6 text-xl">Les customs 5v5 entre potes.</p>
        <BoutonDiscord retour={retour} />
        <p className="mt-4 max-w-md text-zinc-300">
          Réservé aux membres du serveur Discord. On lit seulement ton pseudo, ta photo et la liste de tes serveurs.
        </p>
      </div>
    </div>
  );
}

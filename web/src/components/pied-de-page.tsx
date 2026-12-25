import { Link } from "@tanstack/react-router";
import { Colline } from "@/components/noel";
import { Medina } from "@/components/ramadan";
import { Button } from "@/components/ui/button";
import { estNoel, estRamadan } from "@/lib/images-de-champion";

const DISCORD = "gslastplayer";
/** Discord n'ouvre un profil que par son identifiant numérique, pas par son pseudo. */
const LIEN_DISCORD = "https://discord.com/users/188407821300137984";
const DEPOT = "https://github.com/thomas-bsn/shameless";
const lien = "text-zinc-300 underline-offset-4 hover:text-white hover:underline";

/** En bas de toutes les pages, sauf la draft des champions (ouverte par un lien, sans ce shell). */
export function PiedDePage() {
  return (
    <footer className="mt-16">
      {estNoel() && <Colline />}
      {estRamadan() && <Medina />}
      <div className="bg-plan">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:grid-cols-[2fr_1fr_1.4fr] sm:px-6">
          <div className="flex flex-col gap-3">
            <p className="titre text-4xl">Shameless</p>
            <p className="max-w-sm text-zinc-300">Les customs 5v5 entre potes : on fait les équipes, on joue, et le site retient qui a porté et qui a coulé la game.</p>
          </div>
          <nav aria-label="Pied de page" className="flex flex-col items-start gap-2">
            <Link to="/tutoriel" className={lien}>Comment ça marche</Link>
            <Link to="/companion" className={lien}>Installer le Companion</Link>
            <a href={DEPOT} target="_blank" rel="noreferrer" className={lien}>Code source</a>
          </nav>
          <div className="flex flex-col items-start gap-3">
            <p className="font-semibold">Un bug, une idée ?</p>
            <p className="text-zinc-300">Écris à {DISCORD}.</p>
            <Button asChild className="bg-discord text-[#fff] hover:brightness-110">
              <a href={LIEN_DISCORD} target="_blank" rel="noreferrer">
                <img src="/logos/discord.svg" alt="" className="size-5" />
                M'écrire sur Discord
              </a>
            </Button>
          </div>
        </div>
        <p className="mx-auto max-w-7xl px-4 pb-8 text-xs text-doux sm:px-6">
          Fait par {DISCORD}, open source sous licence MIT. Shameless n'est ni approuvé ni sponsorisé par Riot Games. League of Legends et ses images appartiennent à Riot Games, Inc.
        </p>
      </div>
    </footer>
  );
}

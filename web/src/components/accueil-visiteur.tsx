import { Link } from "@tanstack/react-router";
import { CircleHelpIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Poudreuse } from "@/components/noel";
import { Lanternes } from "@/components/ramadan";
import { Button } from "@/components/ui/button";
import { carreUrl, estNoel, estRamadan } from "@/lib/images-de-champion";
import { loginUrl } from "@/lib/session";

const CHAMPIONS = [
  "Yasuo", "Jinx", "LeeSin", "Ahri", "Thresh", "Darius", "Ezreal", "Vi", "Zed", "Lulu", "Garen", "Azir", "Ashe", "Akali",
  "Amumu", "MissFortune", "Lux", "Riven", "Draven", "Ekko", "Irelia", "Jhin", "Kaisa", "Katarina", "Leona", "Morgana", "Nami", "Orianna",
  "Pyke", "Sejuani", "Sett", "Senna", "Sona", "Sylas", "Syndra", "Talon", "Teemo", "Tristana", "Varus", "Vayne", "Viego", "Yone",
];
const COLONNES = 14;
/** Neuf lignes de quatorze ; onze est premier avec 42, donc deux voisins ne sont jamais le même champion. */
const CASES = Array.from({ length: COLONNES * 9 }, (_, i) => CHAMPIONS[(i * 11) % CHAMPIONS.length]!);
/** La moitié droite, que le texte ne couvre pas. */
const LIBRES = CASES.map((_, i) => i).filter((i) => i % COLONNES > 7);
const RYTHME_MS = 650;

/** Un mur de champions où une draft se joue toute seule : dix choix, bleu puis rouge, et on recommence. */
function MurDeDraft() {
  const [choisis, setChoisis] = useState<number[]>([]);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const minuteur = setInterval(
      () =>
        setChoisis((avant) => {
          if (avant.length === 10) return [];
          const restants = LIBRES.filter((i) => !avant.some((pris) => CASES[pris] === CASES[i]));
          return [...avant, restants[Math.floor(Math.random() * restants.length)]!];
        }),
      RYTHME_MS,
    );
    return () => clearInterval(minuteur);
  }, []);

  return (
    <div aria-hidden className="mur">
      {CASES.map((champion, i) => {
        const tour = choisis.indexOf(i);
        return (
          <span key={i} className={tour < 0 ? undefined : tour % 2 ? "rouge" : "bleu"}>
            <img src={carreUrl(champion)} alt="" />
          </span>
        );
      })}
    </div>
  );
}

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

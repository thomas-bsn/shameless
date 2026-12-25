import { useEffect, useState } from "react";
import { carreUrl } from "@/lib/images-de-champion";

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
export function MurDeDraft() {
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

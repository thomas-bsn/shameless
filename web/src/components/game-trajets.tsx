import { useId } from "react";
import type { Schemas } from "@/api/client";
import { sidesOf } from "@/components/game-scoreboard";
import { reduireLesAnimations } from "@/lib/anime";
import { useChampions } from "@/lib/draft-champions-queries";

/** Un trajet plausible par rôle, côté bleu (base en bas à gauche), sur une carte de 512. Le côté rouge est son miroir. */
const TRACES = [
  "M50 462 L70 330 L72 190 L100 110 L150 82 L72 200",
  "M50 462 L130 260 L170 215 L205 300 L160 330 L250 385 L300 400 L330 330",
  "M50 462 L150 365 L235 285 L265 250 L180 190 L240 280",
  "M50 462 L190 448 L330 446 L410 420 L440 370 L340 442",
  "M50 462 L200 440 L345 432 L330 350 L370 330 L420 405",
];
const MIROIR = "matrix(0 1 1 0 0 0)";

/** Bientôt : les positions des joueurs ne sont pas encore enregistrées, la carte n'est qu'un exemple. */
export function OngletTrajets({ game }: { game: Schemas["GameRecapResponse"] }) {
  const champions = useChampions().data ?? [];
  const id = useId();
  const fige = reduireLesAnimations();
  const carte = champions[0]?.imageUrl.replace(/champion\/.*$/, "map/map11.png");
  return (
    <section aria-labelledby={`${id}titre`} className="grid items-center gap-6 overflow-hidden rounded-xl bg-plan p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="flex flex-col items-start gap-4">
        <span className="rounded-md bg-or px-2.5 py-1 font-bold text-black">Bientôt</span>
        <h2 id={`${id}titre`} className="titre text-5xl">
          Qui était où, et quand
        </h2>
        <p className="text-zinc-300">Tu pourras revoir les déplacements des dix joueurs sur la carte, du début à la fin de la game.</p>
        <p className="text-doux">Il faut pour ça les positions des joueurs, que Shameless ne récupère pas encore.</p>
      </div>
      <figure className="scene">
        <svg viewBox="0 0 512 512" aria-hidden className="w-full rounded-lg bg-black">
          {carte && <image href={carte} width="512" height="512" opacity="0.5" />}
          {sidesOf(game).flatMap(({ side, players }) =>
            players.map((p, i) => {
              const trace = TRACES[i % TRACES.length]!;
              const miroir = side === "red" ? MIROIR : undefined;
              const image = champions.find((c) => c.id === p.championId)?.imageUrl;
              const clip = `${id}${p.playerId}`;
              return (
                <g key={p.playerId} transform={miroir} className={side === "red" ? "stroke-rouge" : "stroke-bleu"}>
                  <path d={trace} strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" strokeLinejoin="round" className="fill-none" />
                  <g transform={fige ? "translate(240 280)" : undefined}>
                    {!fige && (
                      <animateMotion path={trace} dur={`${18 + i * 1.6 + (miroir ? 1 : 0)}s`} keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" repeatCount="indefinite" />
                    )}
                    <g transform={miroir}>
                      <clipPath id={clip}>
                        <circle r="15" />
                      </clipPath>
                      {image && <image href={image} x="-16" y="-16" width="32" height="32" clipPath={`url(#${clip})`} />}
                      <circle r="15" strokeWidth="3" className={image ? "fill-none" : "fill-plan2"} />
                    </g>
                  </g>
                </g>
              );
            }),
          )}
        </svg>
        <figcaption className="mt-2 text-center text-sm text-doux">Un exemple : ce ne sont pas leurs vrais déplacements.</figcaption>
      </figure>
    </section>
  );
}

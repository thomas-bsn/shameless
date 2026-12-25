import { SwordsIcon } from "lucide-react";
import { IconeDEvenement, PhotoDeChampion } from "@/components/replay/evenement";
import { IssueEnDirect, texteDuCote } from "@/components/replay/issue-de-moment";
import { type Lecteur, useInstant } from "@/lib/lecteur-de-replay";
import { donneLAme, dragonsA, ELEMENTS, larvesA, nomDeLaPrise } from "@/lib/objectifs";
import type { Action, Regie } from "@/lib/regie";
import { type Cote, type EvenementDeReplay, phraseDe, type Replay } from "@/lib/replay";
import { NOMS_DE_SERIE, serieDeKills } from "@/lib/replay-effets";
import { dureeDuVoyage, type Saut } from "@/lib/sauts";
import { auBilan, LENTE } from "@/lib/use-regie";
import { cn } from "@/lib/utils";

const GRANDS = ["baron", "atakhan", "dragon", "herald", "inhibiteur"];
const estGrand = (e: EvenementDeReplay) => GRANDS.includes(e.detail ?? "");
const fondDuCote = (side: string | null) => (side === "blue" ? "bg-bleu" : side === "red" ? "bg-rouge" : "bg-gris");

/** Un grand objectif tombe : son nom à l'image, et ce qu'il change pour l'âme. */
export function Entree({ replay, lecteur }: { replay: Replay; lecteur: Lecteur }) {
  const i = useInstant(lecteur, ({ t, vitesse }) => replay.evenements.findLastIndex((e) => estGrand(e) && e.t <= t && t - e.t < Math.max(LENTE, vitesse) * 1900));
  const e = replay.evenements[i];
  if (!e) return null;
  const ame = donneLAme(replay.evenements, e) && ELEMENTS[e.element!]!.ame;
  const pointDAme = e.detail === "dragon" && (e.side === "blue" || e.side === "red") && e.element !== "elder" && dragonsA(replay.evenements, e.side, e.t).pointDAme;
  return (
    <div key={i} className="grande-entree pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-start pt-14 text-center lg:pt-10">
      <p className={cn("titre flex items-center gap-2 px-4 text-4xl sm:gap-4 sm:text-7xl", ame && "text-5xl sm:text-9xl", texteDuCote(e.side))}>
        <IconeDEvenement evenement={e} className={cn("size-10 sm:size-16", ame && "sm:size-24")} />
        {ame || nomDeLaPrise(e)}
      </p>
      {(ame || pointDAme) && <p className="titre text-2xl text-or [text-shadow:0_0_12px_#000,0_0_4px_#000] sm:text-4xl">{ame ? "Quatrième dragon" : "Point d'âme"}</p>}
    </div>
  );
}

/** Qui vient de tuer qui, ou ce qui vient de tomber, en bas de l'image. */
function BandeauDeKill({ replay, lecteur }: { replay: Replay; lecteur: Lecteur }) {
  const i = useInstant(lecteur, ({ t, vitesse }) => replay.evenements.findLastIndex((e) => e.t <= t && t - e.t < Math.max(vitesse, 2) * 2000));
  const e = replay.evenements[i];
  // Un grand objectif a déjà son entrée en haut de l'image.
  if (!e || estGrand(e)) return null;
  const joueur = (numero: number | null) => replay.joueurs.find((j) => j.joueur === numero);
  const [tueur, victime] = [joueur(e.tueur), joueur(e.victime)];
  const serie = serieDeKills(replay.evenements, i);
  return (
    <p key={i} className="glisse flex h-14 -skew-x-[7deg] items-stretch bg-black/90 shadow-[0_8px_30px_#0009] sm:h-18">
      <span className="sr-only">{phraseDe(e, replay.joueurs)}</span>
      <span className={cn("w-2.5", fondDuCote(e.side))} />
      <span aria-hidden className="flex skew-x-[7deg] items-center gap-3 px-4">
        {e.type === "kill" ? (
          <>
            {tueur && <PhotoDeChampion joueur={tueur} className="size-10 sm:size-13" />}
            <span className="titre pt-1 text-2xl sm:text-4xl">{tueur?.prenom ?? "Exécution"}</span>
            {serie > 1 ? <span className="titre bg-or px-2 pt-1 text-xl text-black sm:text-3xl">{NOMS_DE_SERIE[serie]}</span> : <SwordsIcon className="size-5 text-doux" />}
            <span className="titre pt-1 text-2xl text-doux sm:text-4xl">{victime?.prenom}</span>
            {victime && <PhotoDeChampion joueur={victime} className="victime size-10 brightness-60 grayscale sm:size-13" />}
          </>
        ) : (
          <>
            <IconeDEvenement evenement={e} className="size-10" />
            <span className="titre pt-1 text-2xl sm:text-4xl">{nomDeLaPrise(e)}</span>
            {e.detail === "grubs" && <span className="titre pt-1 text-2xl text-doux sm:text-4xl">{larvesA(replay.evenements, e.side, e.t)}/3</span>}
          </>
        )}
      </span>
    </p>
  );
}

/** Le bilan d'un combat : le score, qui est tombé, et celui qui a le plus tué. */
function Bilan({ replay, action, compact }: { replay: Replay; action: Action; compact: boolean }) {
  const kills = action.evenements.filter((e) => e.type === "kill");
  const camp = (side: Cote) => {
    const tombes = replay.joueurs.filter((j) => j.side === side).map((j) => ({ j, morts: kills.filter((e) => e.victime === j.joueur).length })).filter((x) => x.morts > 0);
    return (
      <div className={cn("flex items-center gap-3 sm:gap-5", side === "red" && "flex-row-reverse")}>
        <ul aria-label={side === "blue" ? "Bleus tombés" : "Rouges tombés"} className="grid grid-cols-3 gap-1 sm:flex sm:min-w-44 sm:justify-end sm:gap-1.5">
          {tombes.map(({ j }) => (
            <li key={j.joueur}>
              <PhotoDeChampion joueur={j} className={cn("size-8 border-b-3 grayscale sm:size-11", side === "blue" ? "border-bleu" : "border-rouge")} />
              <span className="sr-only">{j.prenom}</span>
            </li>
          ))}
        </ul>
        <span className={cn("titre w-10 text-center text-6xl sm:w-14 sm:text-7xl", texteDuCote(side), action.kills[side] < action.kills[side === "blue" ? "red" : "blue"] && "opacity-45")}>{action.kills[side]}</span>
      </div>
    );
  };
  const meilleur = replay.joueurs.map((j) => ({ j, n: kills.filter((e) => e.tueur === j.joueur).length })).sort((a, b) => b.n - a.n)[0]!;
  return (
    <section aria-label="Bilan du combat" className={cn("surgit flex items-center bg-linear-to-t from-black via-black/85 to-transparent lg:[mask-image:linear-gradient(to_right,transparent,#000_25%,#000_75%,transparent)]", compact ? "justify-center gap-8 py-2" : "flex-col gap-2 px-2 pt-16 pb-3")}>
      <h3 className="titre text-2xl sm:text-4xl">{action.side === "blue" ? "Les bleus gagnent le combat" : action.side === "red" ? "Les rouges gagnent le combat" : "Combat partagé"}</h3>
      <div className="flex items-center gap-3 sm:gap-6">
        {camp("blue")}
        {camp("red")}
      </div>
      {meilleur.n > 1 && !compact && (
        <p className="flex items-center gap-2 text-sm sm:text-base">
          <PhotoDeChampion joueur={meilleur.j} className={cn("size-8 border-b-3", meilleur.j.side === "blue" ? "border-bleu" : "border-rouge")} />
          <span><strong>{meilleur.j.prenom}</strong> prend {meilleur.n} kills</span>
        </p>
      )}
    </section>
  );
}

/** Qui tombe, puis le bilan du combat. */
export function Annonces({ replay, lecteur, a, principale, compact }: { replay: Replay; lecteur: Lecteur; a: (t: number) => Regie; principale: Action | null; compact: boolean }) {
  const bilan = useInstant(lecteur, ({ t }) => auBilan(a(t).principale, t));
  if (bilan && principale) return <Bilan replay={replay} action={principale} compact={compact} />;
  return (
    <div className={cn("flex items-center justify-center gap-2 pb-3 lg:pb-5", compact ? "gap-4 pb-1" : "flex-col")}>
      <BandeauDeKill replay={replay} lecteur={lecteur} />
      {principale && (
        <p key={principale.de} className="surgit titre flex items-center gap-2 bg-black/70 px-4 pt-1.5 pb-1 text-lg text-doux sm:text-2xl">
          {principale.titre}
          <IssueEnDirect moment={principale} lecteur={lecteur} />
        </p>
      )}
    </div>
  );
}

/** Un sort de voyage vient sûrement d'être lancé : la timeline ne le dit pas, on le déduit d'un trajet impossible à pied. */
export function SautProbable({ replay, lecteur, sauts }: { replay: Replay; lecteur: Lecteur; sauts: Saut[][] }) {
  const cle = useInstant(lecteur, ({ t, vitesse }) => {
    const i = sauts.findIndex((liste) => liste.some((s) => s.nom && Math.abs(t - s.t) < dureeDuVoyage(s, vitesse)));
    return i < 0 ? "" : `${i}/${sauts[i]!.findIndex((s) => s.nom && Math.abs(t - s.t) < dureeDuVoyage(s, vitesse))}`;
  });
  if (!cle) return null;
  const [i, k] = cle.split("/").map(Number) as [number, number];
  const joueur = replay.joueurs[i]!;
  return (
    <p key={cle} className={cn("surgit flex items-center gap-2 border-b-3 bg-black/80 py-1 pr-3 pl-1 text-sm", joueur.side === "blue" ? "border-bleu" : "border-rouge")}>
      <PhotoDeChampion joueur={joueur} className="size-7" />
      <span><strong>{joueur.prenom}</strong> : {sauts[i]![k]!.nom} probable<span className="text-doux max-sm:hidden">, instant estimé</span></span>
    </p>
  );
}

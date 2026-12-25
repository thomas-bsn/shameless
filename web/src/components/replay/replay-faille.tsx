import { FastForwardIcon, MinimizeIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Acteurs } from "@/components/replay/acteurs";
import { Ailleurs } from "@/components/replay/ailleurs";
import { Annonces, Entree, SautProbable } from "@/components/replay/annonces";
import { BarreDeLecture, Heure } from "@/components/replay/barre-de-lecture";
import { CarteEnRelief } from "@/components/replay/carte-en-relief";
import { Compteur, EquipeVive, type Roles } from "@/components/replay/equipe-vive";
import { Frise } from "@/components/replay/frise";
import { texteDuCote } from "@/components/replay/issue-de-moment";
import { MenuAffichage } from "@/components/replay/menu-affichage";
import { ObjectifsDeCamp } from "@/components/replay/objectifs-de-camp";
import "@/components/replay/replay.css";
import { Button } from "@/components/ui/button";
import { changerAffichage, useAffichage } from "@/lib/affichage-du-replay";
import { type Lecteur, useInstant, useLecteur } from "@/lib/lecteur-de-replay";
import { type Cote, killsDuCote, type Moment, type Replay } from "@/lib/replay";
import { BATIMENTS, chutes, etatDuBatiment } from "@/lib/replay-effets";
import { sautsDuReplay } from "@/lib/sauts";
import { type Cadre, useConduite } from "@/lib/use-conduite";
import { useLargeur } from "@/lib/use-largeur";
import { useRegie, useRythme } from "@/lib/use-regie";
import { useReveil } from "@/lib/use-reveil";
import { cn } from "@/lib/utils";

const CADRE: Cadre = { distance: 0.42, elevation: 0.74, balayage: 0.7, audela: 0 };
/** Quand les commandes ou, sur téléphone, les annonces occupent le bas de l'image, l'action remonte au-dessus d'elles. */
const CADRE_REMONTE: Cadre = { ...CADRE, audela: -0.09 };
const repliDe = (moment: Moment | null) => (moment?.centre ? { centre: moment.centre, zoom: 1.6 } : undefined);
const LANES = ["haut", "milieu", "bas"];

/** Les inhibiteurs à terre. Leur retour n'est pas dans la timeline : cinq minutes, c'est une estimation. */
function InhibiteursATerre({ replay, lecteur }: { replay: Replay; lecteur: Lecteur }) {
  const tombes = useMemo(() => {
    const instants = chutes(replay.evenements);
    return BATIMENTS.flatMap((b, i) => (b.type === "inhibiteur" ? [{ b, tombeA: instants[i]! }] : [])).map((x, i) => ({ ...x, lane: LANES[i % 3]! }));
  }, [replay]);
  const restes = useInstant(lecteur, ({ t }) =>
    tombes.map(({ b, tombeA }) => {
      const { debout, depuis } = etatDuBatiment(b, tombeA, t);
      return debout ? 0 : Math.ceil((300_000 - depuis!) / 60_000);
    }).join(),
  ).split(",");
  if (restes.every((r) => r === "0")) return null;
  return (
    <p className="pointer-events-none absolute top-3 left-3 z-10 flex max-w-[65%] flex-wrap gap-x-2 text-xs lg:left-60 lg:max-w-none text-doux [text-shadow:0_0_6px_#000,0_0_2px_#000] sm:text-sm">
      Retour estimé des inhibiteurs :
      {tombes.map(({ b, lane }, i) => (restes[i] === "0" ? null : <span key={i}><span className={texteDuCote(b.side)}>{lane}</span> {restes[i]} min</span>))}
    </p>
  );
}

function Score({ replay, lecteur }: { replay: Replay; lecteur: Lecteur }) {
  const kills = (side: Cote) => ({ t }: Lecteur) => killsDuCote(replay.evenements, side, t);
  const [bleus, rouges] = [useInstant(lecteur, kills("blue")), useInstant(lecteur, kills("red"))];
  return (
    <div className="flex items-start justify-center gap-2 sm:gap-6 lg:items-center">
        <ObjectifsDeCamp replay={replay} lecteur={lecteur} side="blue" />
        <p className="titre flex items-baseline gap-2 text-3xl sm:gap-4 sm:text-5xl">
          <span className="sr-only">Kills, bleus puis rouges : </span>
          <Compteur valeur={bleus} className="min-w-7 text-right text-bleu sm:min-w-12" />
          <Heure lecteur={lecteur} className="min-w-11 text-center text-lg text-doux sm:min-w-18 sm:text-3xl" />
          <Compteur valeur={rouges} className="min-w-7 text-rouge sm:min-w-12" />
        </p>
        <ObjectifsDeCamp replay={replay} lecteur={lecteur} side="red" />
    </div>
  );
}

/** Seule sur l'écran, la carte garde toujours sa sortie. */
function SortirDeLaCarteSeule() {
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => void (e.key === "Escape" && changerAffichage({ carteSeule: false }));
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);
  return (
    <Button autoFocus variant="outline" size="sm" className="surgit absolute top-3 right-3 z-20 min-h-10" onClick={() => changerAffichage({ carteSeule: false })}>
      <MinimizeIcon />
      Quitter la carte seule
    </Button>
  );
}

/** Rend le rythme à la régie, après qu'on a choisi une vitesse. */
function ReprendreLeRythme({ rythme, onReprendre }: { rythme: boolean; onReprendre: () => void }) {
  if (rythme) return null;
  return (
    <Button variant="outline" size="sm" className="self-start" onClick={onReprendre}>
      <FastForwardIcon />
      Reprendre le rythme automatique
    </Button>
  );
}

/** Le replay d'une game : la caméra va d'elle-même d'une action à l'autre, et l'interface s'efface quand on regarde. */
export default function ReplayFaille({ replay, roles, teleporteurs }: {
  replay: Replay;
  roles: Roles;
  /** Qui a le sort Téléportation, par numéro ; null si ses sorts sont inconnus. */
  teleporteurs: Partial<Record<number, boolean | null>>;
}) {
  const sauts = useMemo(() => sautsDuReplay(replay, teleporteurs), [replay, teleporteurs]);
  const lecteur = useLecteur(replay, 10);
  const regie = useRegie(replay, lecteur);
  const [rythme, setRythme] = useRythme(lecteur, regie.a);
  const [repere, setRepere] = useState<number | null>(null);
  const [eveille, reveiller] = useReveil(lecteur);
  const etroit = useLargeur() < 1024;
  const affichage = useAffichage();
  const conduite = useConduite(replay, regie.a, (eveille || etroit) && !affichage.carteSeule ? CADRE_REMONTE : CADRE);
  const { principale } = regie;
  const { carteSeule: seule, jour, trainees, teleportations, buissons, noms } = affichage;
  const reglages = useMemo(() => ({ jour, trainees, teleportations, buissons, noms }), [jour, trainees, teleportations, buissons, noms]);
  const commandes = (
    <>
      {affichage.frise && <Frise liste={regie.cles} rang={regie.rang} enCours={regie.enCours} onChoisir={regie.choisir} lecteur={lecteur} />}
      <BarreDeLecture replay={replay} lecteur={lecteur} />
      <ReprendreLeRythme rythme={rythme} onReprendre={() => setRythme(true)} />
    </>
  );
  const equipe = { replay, lecteur, roles, repere, onReperer: setRepere, sansStats: !affichage.stats };
  const effacable = cn("transition-opacity duration-500 focus-within:opacity-100", !eveille && "opacity-0");
  return (
    <div className="flex flex-col gap-3" onPointerMove={reveiller} onPointerDown={reveiller} onKeyDown={reveiller}>
      {!seule && <Score replay={replay} lecteur={lecteur} />}
      <CarteEnRelief replay={replay} lecteur={lecteur} repere={repere} conduite={conduite} reglages={reglages} regie={regie.a} sauts={sauts} rendre="Rendre la caméra" placeDesBoutons={cn(effacable, "max-sm:hidden sm:top-3 sm:bottom-auto sm:right-44 lg:right-100", seule && "hidden")} cadrageDeRepli={repliDe(principale)} className="h-[120vw] lg:h-[clamp(440px,100dvh-13.5rem,900px)]">
        {seule ? (
          <SortirDeLaCarteSeule />
        ) : (
          <>
            <InhibiteursATerre replay={replay} lecteur={lecteur} />
            {affichage.annonces && <Entree replay={replay} lecteur={lecteur} />}
            {!etroit && affichage.equipes && (
              <>
                <div className={cn("absolute inset-y-0 left-0 z-10 flex w-72 items-center bg-linear-to-r from-black/90 via-black/60 via-65% to-transparent pr-14 pb-48 pl-2", effacable)}><EquipeVive {...equipe} side="blue" className="w-full lg:gap-0 [@media(max-height:900px)]:origin-left [@media(max-height:900px)]:scale-80" /></div>
                <div className={cn("absolute inset-y-0 right-0 z-10 flex w-72 items-center bg-linear-to-l from-black/90 via-black/60 via-65% to-transparent pr-2 pb-48 pl-14", effacable)}><EquipeVive {...equipe} side="red" className="w-full lg:gap-0 [@media(max-height:900px)]:origin-right [@media(max-height:900px)]:scale-80" /></div>
              </>
            )}
            {principale && affichage.equipes && (etroit || !eveille) && (
              <div key={principale.de}>
                <Acteurs replay={replay} lecteur={lecteur} action={principale} side="blue" />
                <Acteurs replay={replay} lecteur={lecteur} action={principale} side="red" />
              </div>
            )}
            {affichage.vignette && <Ailleurs replay={replay} lecteur={lecteur} action={regie.autre} onSuivre={regie.suivre} className="top-16 right-2 sm:right-6 lg:right-60" />}
            <MenuAffichage affichage={affichage} className={cn("absolute top-2 right-2 z-20 sm:top-3 lg:right-60", effacable, "max-lg:opacity-100")} />
            {/* Les annonces se posent sur les commandes, et redescendent quand elles s'effacent. */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
              {affichage.annonces && affichage.teleportations && <div className="flex justify-center pb-2"><SautProbable replay={replay} lecteur={lecteur} sauts={sauts} /></div>}
              {affichage.annonces && <Annonces replay={replay} lecteur={lecteur} a={regie.a} principale={principale} compact={!etroit && eveille} />}
              {!etroit && (
                <div className={cn("grid transition-[grid-template-rows,opacity] duration-500", eveille ? "pointer-events-auto grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0")}>
                  <div className="min-h-0 overflow-hidden bg-linear-to-t from-black via-black/85 to-black/40">
                    <div className="flex flex-col gap-2 px-6 pt-3 pb-3">{commandes}</div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </CarteEnRelief>
      {etroit && !seule && (
        <>
          {commandes}
          {affichage.equipes && <EquipeVive {...equipe} side="blue" />}
          {affichage.equipes && <EquipeVive {...equipe} side="red" />}
        </>
      )}
    </div>
  );
}

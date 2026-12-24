import { createFileRoute } from "@tanstack/react-router";
import { CheckIcon, CopyIcon, DownloadIcon, PauseIcon, PlayIcon, ShuffleIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Crottin } from "@/components/grosse-merde";
import { AnneauDeNote } from "@/components/icones-de-jeu/anneau-de-note";
import { BadgeDeTitre } from "@/components/icones-de-jeu/badge-de-titre";
import { Page } from "@/components/page";
import { SujetDuTutoriel, sujets } from "@/components/tutoriel-sujets";
import { Button } from "@/components/ui/button";
import { COST_TIERS } from "@/lib/cost";
import { marquerGuideVu } from "@/lib/guide-vu";
import { portraitUrl, splashUrl } from "@/lib/images-de-champion";
import { LIEN_DU_COMPANION } from "@/lib/liens";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

/** Page publique : pas de session requise. */
export const Route = createFileRoute("/tutoriel")({
  component: Tutoriel,
});

interface Etape {
  titre: string;
  texte: string;
  image: ReactNode;
}
interface Guide {
  titre: string;
  phrase: string;
  champion: string;
  etapes: Etape[];
}

const FAUX_BOUTON = "inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-semibold text-black";

/** Des champions en file, le premier choisi quand on le demande. */
const Portraits = ({ champions, choisi }: { champions: string[]; choisi?: string }) => (
  <span className="flex gap-1.5">
    {champions.map((c) => (
      <img
        key={c}
        src={portraitUrl(c)}
        alt=""
        className={cn("h-26 w-14 rounded-md object-cover", choisi && (c === choisi ? "ring-3 ring-white" : "opacity-35 grayscale"))}
      />
    ))}
  </span>
);

/** Une étape par action, selon ce qu'on vient faire ce soir. */
const GUIDES: Guide[] = [
  {
    titre: "Je joue",
    phrase: "On me dit quand, je lance LoL.",
    champion: "Yasuo",
    etapes: [
      {
        titre: "Connecte-toi avec Discord",
        texte: "Relie ton compte à ton joueur : tu retrouves tes games et tes stats.",
        image: <span className="rounded-lg bg-discord px-4 py-2 font-semibold text-[#fff]">Se connecter</span>,
      },
      {
        titre: "Va dans le vocal",
        texte: "L'organisateur ajoute d'un clic tous ceux qui y sont. Il en faut dix.",
        image: <Portraits champions={["LeeSin", "Darius", "Lulu", "Ezreal"]} />,
      },
      {
        titre: "Joue ta game",
        texte: "Une fois la draft finie, rejoins la partie personnalisée dans LoL et prends le champion prévu.",
        image: <Portraits champions={["Yasuo", "Ahri", "Jinx", "Thresh"]} choisi="Yasuo" />,
      },
      {
        titre: "Vote et regarde tes stats",
        texte: "Le vote de LA GROSSE MERDE dure dix minutes dans Discord. Ta note arrive toute seule.",
        image: (
          <span className="flex items-center gap-5">
            <AnneauDeNote note={76} className="size-18 [&_.titre]:text-3xl" />
            <Crottin className="size-16" />
          </span>
        ),
      },
    ],
  },
  {
    titre: "Je suis capitaine",
    phrase: "Je choisis les champions de mon équipe.",
    champion: "Azir",
    etapes: [
      {
        titre: "Ouvre ton lien",
        texte: "Le bot te l'envoie en message privé. Garde-le pour toi : avec lui, on drafte à ta place.",
        image: <span className="chiffre rounded-lg bg-fond px-4 py-3 text-sm">/draft/capitaine/…</span>,
      },
      {
        titre: "Mets-toi prêt",
        texte: "La draft démarre toute seule dès que les deux capitaines sont prêts.",
        image: (
          <span className={cn(FAUX_BOUTON, "bg-vert")}>
            <CheckIcon className="size-5" />
            Prêt
          </span>
        ),
      },
      {
        titre: "Bannis, puis choisis",
        texte: "Le temps est compté à chaque tour. Décide en vocal avec ton équipe.",
        image: <Portraits champions={["Zed", "Akali", "Ahri"]} choisi="Ahri" />,
      },
      {
        titre: "Besoin d'une pause ?",
        texte: "Une par capitaine, cinq minutes au plus. L'autre capitaine doit être d'accord.",
        image: (
          <span className="inline-flex items-center gap-2 rounded-lg px-4 py-2 font-semibold ring-1 ring-white/40">
            <PauseIcon className="size-5" />
            Pause
          </span>
        ),
      },
    ],
  },
  {
    titre: "J'organise",
    phrase: "J'ouvre la soirée et je fais les équipes.",
    champion: "TwistedFate",
    etapes: [
      {
        titre: "Ouvre la soirée",
        texte: "Le bouton est sur la page Ce soir.",
        image: (
          <span className={FAUX_BOUTON}>
            <PlayIcon className="size-5 fill-current" />
            Ouvrir une soirée
          </span>
        ),
      },
      {
        titre: "Choisis les dix joueurs",
        texte: "Ajoute d'un coup ceux qui sont en vocal, puis complète à la main.",
        image: <span className="titre text-7xl">10/10</span>,
      },
      {
        titre: "Fais les équipes",
        texte: "Tire-les au sort, équilibrées ou non, ou laisse deux capitaines choisir. Puis crée la série.",
        image: (
          <span className="flex items-center gap-4">
            <span className="titre text-5xl text-bleu">16,8</span>
            <ShuffleIcon className="size-8" />
            <span className="titre text-5xl text-rouge">16,3</span>
          </span>
        ),
      },
      {
        titre: "Fais brancher le Companion",
        texte: "Un seul joueur sous Windows suffit : il entre le code, et les stats arrivent toutes seules.",
        image: (
          <span className="flex items-center gap-3">
            <img src="/companion.png" alt="" className="size-16 rounded-xl" />
            <span className="flex items-center gap-2 rounded-lg bg-fond px-4 py-3 font-semibold">
              Code Companion
              <CopyIcon className="size-4 text-doux" />
            </span>
          </span>
        ),
      },
    ],
  },
];

const MOTS: { cle: string; mot: ReactNode; sens: string }[] = [
  {
    cle: "cost",
    mot: (
      <span className="titre flex gap-1.5 text-3xl">
        {[...COST_TIERS].reverse().map((t) => (
          <span key={t} className={costTierTexte[t]}>
            {t}
          </span>
        ))}
      </span>
    ),
    sens: "Le cost : ton niveau estimé, de D à SS. Il sert à équilibrer les équipes.",
  },
  { cle: "bo3", mot: <span className="titre text-3xl">BO3</span>, sens: "Une série : la première équipe à deux victoires gagne. En BO5, il en faut trois." },
  {
    cle: "fearless",
    mot: <span className="titre text-3xl">Fearless</span>,
    sens: "Un champion joué dans une game ne peut plus être pris dans la suite de la série.",
  },
  { cle: "mvp", mot: <BadgeDeTitre titre="MVP" />, sens: "La meilleure note de l'équipe gagnante." },
  { cle: "ace", mot: <BadgeDeTitre titre="ACE" />, sens: "La meilleure note de l'équipe perdante." },
  { cle: "dofd", mot: <BadgeDeTitre titre="DOFD" />, sens: "Le pire joueur de la game, élu par vote secret dans Discord." },
];

function Tutoriel() {
  const [choisi, setChoisi] = useState(0);
  const guide = GUIDES[choisi]!;
  useEffect(marquerGuideVu, []);

  return (
    <Page className="flex flex-col gap-12">
      <div className="flex flex-col gap-5">
        <h1 className="titre text-[clamp(44px,6vw,80px)]">Comment ça marche</h1>
        <div role="group" aria-label="Ton rôle ce soir" className="choix-guide">
          {GUIDES.map((g, i) => (
            <button key={g.titre} type="button" aria-pressed={i === choisi} onClick={() => setChoisi(i)} className={cn(i === choisi && "choisi")}>
              <img src={splashUrl(g.champion)} alt="" />
              <span className="texte-guide">
                <span className="block">
                  <span className="titre block text-[clamp(30px,3.4vw,50px)]">{g.titre}</span>
                  <span className="hidden text-zinc-200 sm:block">{g.phrase}</span>
                </span>
              </span>
            </button>
          ))}
        </div>
        <section key={guide.titre} aria-label={guide.titre}>
          <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {guide.etapes.map((e, i) => (
              <li key={e.titre} className="surgit flex flex-col overflow-hidden rounded-xl bg-plan">
                <div aria-hidden className="flex h-38 items-center justify-center bg-plan2 px-3">
                  {e.image}
                </div>
                <div className="flex gap-4 p-5">
                  <span className="titre text-6xl text-or">{i + 1}</span>
                  <div>
                    <h2 className="titre text-3xl">{e.titre}</h2>
                    <p className="mt-2 text-zinc-300">{e.texte}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="mots" className="flex flex-col gap-4">
        <h2 id="mots" className="titre text-4xl">
          Les mots à connaître
        </h2>
        <dl className="grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {MOTS.map(({ cle, mot, sens }) => (
            <div key={cle}>
              <dt className="flex min-h-9 items-center">{mot}</dt>
              <dd className="mt-1 text-zinc-300">{sens}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="titre text-4xl">En détail</h2>
          <Button variant="outline" asChild>
            <a href={LIEN_DU_COMPANION}>
              <DownloadIcon />
              Companion pour Windows
            </a>
          </Button>
        </div>
        {sujets.map((sujet) => (
          <SujetDuTutoriel key={sujet.id} sujet={sujet} />
        ))}
      </div>
    </Page>
  );
}

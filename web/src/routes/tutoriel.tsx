import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, LinkIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { BadgeDeTitre } from "@/components/icones-de-jeu/badge-de-titre";
import { Page } from "@/components/page";
import { LogoDuCost } from "@/components/rank";
import { SujetDuTutoriel, sujets } from "@/components/tutoriel-sujets";
import { Button } from "@/components/ui/button";
import { COST_TIERS } from "@/lib/cost";
import { marquerGuideVu } from "@/lib/guide-vu";
import { splashUrl } from "@/lib/images-de-champion";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Role = "organisateur" | "capitaine";

/** Page publique : pas de session requise. Le rôle est dans l'adresse : « retour » du navigateur ramène au choix. */
export const Route = createFileRoute("/tutoriel")({
  validateSearch: (search: Record<string, unknown>): { role?: Role } =>
    search.role === "organisateur" || search.role === "capitaine" ? { role: search.role } : {},
  component: Tutoriel,
});

interface Etape {
  titre: string;
  texte: string;
  court: string;
  image: string;
  /** Une capture du site de 1440 × 900, dans public/aide. */
  ecran?: string;
  /** Ce que l'étape montre à la place d'une capture. */
  Visuel?: () => ReactNode;
  /** Ce qu'il faut regarder ou cliquer sur la capture : x, y, largeur, hauteur. */
  cible?: [number, number, number, number];
  /** L'étape demande le Companion : un bouton mène à sa page. */
  companion?: true;
}

const JOUER = { court: "Jouer", image: splashUrl("Hecarim", 4), ecran: "game", cible: [752, 205, 152, 288] } satisfies Partial<Etape>;

const GUIDES: Record<Role, { titre: string; phrase: string; image: string; etapes: Etape[] }> = {
  organisateur: {
    titre: "J'organise",
    phrase: "Tu ouvres la soirée, tu fais les équipes, tu lances.",
    image: splashUrl("Graves", 25),
    etapes: [
      { titre: "Ouvre la soirée", texte: "Un seul bouton, sur la page Ce soir.", court: "Ouvrir", image: splashUrl("Sona", 6), ecran: "ouvrir", cible: [104, 716, 239, 56] },
      { titre: "Prends dix joueurs", texte: "Ceux du vocal s'ajoutent d'un clic.", court: "Joueurs", image: splashUrl("Samira", 35), ecran: "joueurs", cible: [709, 148, 214, 44] },
      { titre: "Fais les équipes", texte: "Au sort, ou par deux capitaines.", court: "Équipes", image: splashUrl("TwistedFate", 11), ecran: "equipes", cible: [1113, 717, 206, 56] },
      { titre: "Lance le Companion", texte: "Un seul joueur l'ouvre sur son PC Windows. Connecté une fois avec Discord, il trouve la série tout seul.", court: "Companion", image: splashUrl("Veigar", 8), ecran: "companion", cible: [1016, 732, 321, 56], companion: true },
      { titre: "Jouez", texte: "Le score et les stats arrivent tout seuls.", ...JOUER },
    ],
  },
  capitaine: {
    titre: "Je suis capitaine",
    phrase: "Tu reçois un lien, tu te mets prêt, tu fais la draft. À chaque game, tu reviens sur ce lien.",
    image: splashUrl("MissFortune", 8),
    etapes: [
      { titre: "Ouvre ton lien", texte: "L'organisateur te l'envoie. Si ton Discord est lié au site, le bot s'en charge. Garde-le pour toi.", court: "Lien", image: splashUrl("Blitzcrank", 6), Visuel: DeuxLiens },
      { titre: "Mets-toi prêt", texte: "Vérifie les rôles de ton équipe (et le side, si c'est à toi de le choisir). La draft démarre quand vous êtes prêts tous les deux.", court: "Prêt", image: splashUrl("Garen", 13), ecran: "pret", cible: [637, 507, 164, 56] },
      { titre: "Bannis, puis choisis", texte: "Décide avec ton équipe avant la fin du temps.", court: "Draft", image: splashUrl("Azir", 14), ecran: "capitaine", cible: [784, 676, 69, 69] },
      { titre: "Jouez", texte: "Reproduisez la draft dans le lobby, et c'est parti.", ...JOUER },
      { titre: "Game finie ? Rouvre ton lien", texte: "C'est le même pour toute la série. La game suivante se prépare dessus.", court: "Suivante", image: splashUrl("Ekko", 0), Visuel: SerieSurUnLien },
    ],
  },
};

const MOTS: { cle: string; mot: ReactNode; sens: string }[] = [
  {
    cle: "cost",
    mot: (
      <span className="titre flex gap-1.5 text-2xl">
        {[...COST_TIERS].reverse().map((t) => (
          <span key={t} className={cn("flex flex-col items-center gap-1", costTierTexte[t])}>
            <LogoDuCost tier={t} className="size-8" />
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
  { cle: "dofd", mot: <BadgeDeTitre titre="DOFD" />, sens: "Le pire joueur de la game, élu par vote dans Discord. À la clôture, tout le monde voit qui a voté pour qui." },
];

function Tutoriel() {
  const { role } = Route.useSearch();
  useEffect(marquerGuideVu, []);

  if (role) return <Etapes key={role} role={role} />;
  return (
    <>
      <ChoixDuRole />
      <Page className="flex flex-col gap-12">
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
              <Link to="/companion">
                <DownloadIcon />
                Companion pour Windows
              </Link>
            </Button>
          </div>
          {sujets.map((sujet) => (
            <SujetDuTutoriel key={sujet.id} sujet={sujet} />
          ))}
        </div>
      </Page>
    </>
  );
}

/** Tout est éteint ; le côté visé s'allume en entier, depuis le curseur. */
function ChoixDuRole() {
  const [allume, setAllume] = useState<Role | null>(null);
  const eclairer = (role: Role) => (e: PointerEvent<HTMLElement>) => {
    const cadre = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - cadre.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - cadre.top}px`);
    setAllume(role);
  };
  return (
    <div className="aide aide-choix" onPointerLeave={() => setAllume(null)}>
      <h1 className="sr-only">Comment ça marche</h1>
      <p className="question titre">Tu fais quoi ce soir ?</p>
      {(["organisateur", "capitaine"] as const).map((role) => {
        const { titre, phrase, image } = GUIDES[role];
        return (
          <Link
            key={role}
            to="/tutoriel"
            search={{ role }}
            aria-label={titre}
            className={cn("cote-aide", role, role === allume && "allume")}
            onPointerMove={eclairer(role)}
            onFocus={() => setAllume(role)}
            onBlur={() => setAllume(null)}
          >
            <img src={image} alt="" className="eteint" />
            <img src={image} alt="" className="eclaire" />
            <span className="halo" />
            <span className="texte">
              <span className="titre block">{titre}</span>
              <span className="phrase">{phrase}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** Les étapes d'un rôle : une phrase, et le vrai écran où ça se passe. */
function Etapes({ role }: { role: Role }) {
  const { etapes } = GUIDES[role];
  const navigate = Route.useNavigate();
  const [n, setN] = useState(0);
  const etape = etapes[n]!;
  const derniere = n === etapes.length - 1;

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setN((v) => Math.min(etapes.length - 1, v + 1));
      if (e.key === "ArrowLeft") setN((v) => Math.max(0, v - 1));
      if (e.key === "Escape") void navigate({ search: {} });
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [etapes.length, navigate]);

  return (
    <div className={cn("aide aide-etapes", role)}>
      <img key={etape.image} src={etape.image} alt="" className="fond" />
      <div className="voile" />
      <Braises role={role} />
      <Link to="/tutoriel" search={{}} className="absolute top-5 left-6 z-20 flex min-h-11 items-center gap-2 rounded-full bg-black/70 pr-4 pl-3 font-semibold hover:bg-white hover:text-black">
        <ChevronLeftIcon className="size-5" />
        Changer de rôle
      </Link>

      <div className="propos">
        <div key={n} aria-live="polite">
          <h1 className="titre">{etape.titre}</h1>
          <p>{etape.texte}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {etape.companion && (
            <Button size="lg" variant="outline" asChild>
              <Link to="/companion">
                <DownloadIcon />
                Télécharger le Companion
              </Link>
            </Button>
          )}
          {derniere ? (
            <Button size="lg" asChild>
              <Link to="/soiree">
                Aller à Ce soir
                <ChevronRightIcon />
              </Link>
            </Button>
          ) : (
            <Button size="lg" onClick={() => setN(n + 1)}>
              Suivant
              <ChevronRightIcon />
            </Button>
          )}
        </div>
      </div>

      {etape.Visuel ? (
        <etape.Visuel />
      ) : (
        <div aria-hidden className="pile">
          {etapes.map((e, i) => e.ecran && (
            <div key={e.ecran} className="ecran" data-rang={i < n ? "passe" : i - n} onClick={() => setN(i === n && !derniere ? n + 1 : i)}>
              <img src={`/aide/${e.ecran}.jpg`} alt="" />
              {i === n && e.cible && (
                <svg viewBox="0 0 1440 900">
                  <rect x={e.cible[0]} y={e.cible[1]} width={e.cible[2]} height={e.cible[3]} rx="10" />
                  <rect className="appel" x={e.cible[0]} y={e.cible[1]} width={e.cible[2]} height={e.cible[3]} rx="10" />
                </svg>
              )}
            </div>
          ))}
        </div>
      )}

      <nav aria-label="Étapes" className="pas">
        {etapes.map((e, i) => (
          <button key={e.court} type="button" aria-label={e.titre} aria-current={i === n ? "step" : undefined} onClick={() => setN(i)} className={cn("titre", i <= n && "fait")}>
            <span>{e.court}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Le Lien capitaine arrive par l'organisateur ou, Discord lié, par le bot : bandeau, texte et bouton du vrai message d'Uchuu. */
function DeuxLiens() {
  return (
    <div className="deux-liens">
      <section aria-label="Discord pas lié">
        <h2 className="titre">Discord pas lié</h2>
        <div className="message">
          <span aria-hidden className="rond">L</span>
          <div>
            <b>Léa</b> <small>organisatrice</small>
            <p>T'es capitaine de l'Équipe A, voilà ton lien&nbsp;:</p>
            <span className="lien-recu">{window.location.host}/draft/capitaine/x7Kp…</span>
          </div>
        </div>
      </section>
      <section aria-label="Discord lié">
        <h2 className="titre">Discord lié</h2>
        <div className="message">
          <img src="/aide/uchuu.png" alt="" className="rond" />
          <div>
            <b>Uchuu</b> <small className="app">APP</small>
            <img src="/aide/uchuu-capitaine.png" alt="Tu es Capitaine, Équipe A" className="bandeau" />
            <p className="cadre">
              La draft démarre quand les deux Capitaines sont prêts.
              <br />🤫 Ce lien est pour toi seul.
            </p>
            <span className="lien-recu bouton">⚔️ Ouvrir ma draft</span>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Le même lien mène à chaque game : la première est finie, la deuxième se prépare, la troisième fera pareil. */
function SerieSurUnLien() {
  return (
    <div className="serie-lien">
      <span className="fil">
        <LinkIcon aria-hidden className="size-5" />
        Ton lien
      </span>
      <ol>
        <li>
          <img src={splashUrl("Hecarim", 4)} alt="" />
          <div>
            <h2 className="titre">Game 1</h2>
            <p>Terminée</p>
          </div>
        </li>
        <li>
          <img src={splashUrl("Azir", 14)} alt="" />
          <div>
            <h2 className="titre">Game 2</h2>
            <ul>
              {["Vérifie les rôles", "Le perdant choisit le side", "Mets-toi prêt"].map((geste) => (
                <li key={geste}>
                  <CheckIcon aria-hidden strokeWidth={3.5} />
                  {geste}
                </li>
              ))}
            </ul>
          </div>
        </li>
        <li>
          <img src={splashUrl("Garen", 13)} alt="" />
          <div>
            <h2 className="titre">Game 3</h2>
            <p>Pareil</p>
          </div>
        </li>
      </ol>
    </div>
  );
}

/** Des braises qui montent devant le décor, à la couleur du rôle. */
function Braises({ role }: { role: Role }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = toile.current!;
    const x = c.getContext("2d");
    if (!x || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const taille = () => {
      c.width = c.clientWidth;
      c.height = c.clientHeight;
    };
    taille();
    window.addEventListener("resize", taille);
    const braises = Array.from({ length: 60 }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 2.5, v: 0.2 + Math.random() * 0.7 }));
    let image = 0;
    const dessiner = (t: number) => {
      x.clearRect(0, 0, c.width, c.height);
      x.fillStyle = role === "organisateur" ? "#f2c14e" : "#4c9aff";
      for (const b of braises) {
        b.y = b.y < 0 ? c.height : b.y - b.v;
        b.x += Math.sin(t / 900 + b.r * 9) * 0.3;
        x.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + b.r * 40));
        x.beginPath();
        x.arc(b.x, b.y, b.r, 0, 7);
        x.fill();
      }
      image = requestAnimationFrame(dessiner);
    };
    image = requestAnimationFrame(dessiner);
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener("resize", taille);
    };
  }, [role]);
  return <canvas ref={toile} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}

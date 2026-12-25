import { Link } from "@tanstack/react-router";
import { CoinsIcon, CrownIcon, EyeIcon, FlameIcon, HeartPulseIcon, type LucideIcon, SwordsIcon, UsersIcon } from "lucide-react";
import type { Schemas } from "@/api/client";
import { AnneauDeNote } from "@/components/icones-de-jeu/anneau-de-note";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { nombreLabel, partLabel, posteLabel } from "@/lib/game";
import { cn } from "@/lib/utils";

type Participant = Schemas["GameHistoryParticipantDto"];
type Impact = Schemas["ImpactDuJoueur"];
type FaceAFace = NonNullable<Impact["faceAFace"]>;
type Groupe = Schemas["GroupeDImpact"];
type Critere = Schemas["CritereDeNote"];
type Axe = Schemas["AxeDImpact"];
type Side = "blue" | "red";

const ORDRE: Groupe[] = ["Global", "VsAdversaire", "Objectifs", "Equipe", "Role"];

const NOMS_DE_GROUPE: Record<Exclude<Groupe, "Role">, string> = {
  Global: "Global",
  VsAdversaire: "Vs adversaire",
  Objectifs: "Objectifs",
  Equipe: "Équipe",
};

type Format = "decimal1" | "entier" | "part" | "oui-non";

const CRITERES: Record<Critere, { nom: string; format: Format }> = {
  Kda: { nom: "KDA", format: "decimal1" },
  ParticipationAuxKills: { nom: "Participation aux kills", format: "part" },
  CsParMinute: { nom: "CS par minute", format: "decimal1" },
  DegatsParMinute: { nom: "Dégâts par minute", format: "entier" },
  VisionParMinute: { nom: "Vision par minute", format: "decimal1" },
  ObjectifsParMinute: { nom: "Dégâts aux objectifs par minute", format: "entier" },
  OrParMinute: { nom: "Or par minute", format: "entier" },
  PartDesKills: { nom: "Part des kills de l'équipe", format: "part" },
  PartDesDegats: { nom: "Part des dégâts de l'équipe", format: "part" },
  PartDeLOr: { nom: "Part de l'or de l'équipe", format: "part" },
  Victoire: { nom: "Victoire", format: "oui-non" },
};

function valeurLabel(valeur: number, format: Format): string {
  switch (format) {
    case "decimal1":
      return nombreLabel(valeur, 1);
    case "entier":
      return nombreLabel(valeur, 0);
    case "part":
      return partLabel(valeur, 1);
    case "oui-non":
      return valeur >= 0.5 ? "oui" : "non";
  }
}

const pointsLabel = (points: number): string => `+${nombreLabel(points, 1)}`;

/** Chaque axe : son nom, son icône et ses mesures, telles que les décrit l'ADR 0011. */
export const AXES: Record<Axe, { nom: string; icone: LucideIcon; mesures: string }> = {
  Combat: { nom: "Combat", icone: SwordsIcon, mesures: "KDA, dégâts par minute, part des dégâts de l'équipe." },
  Economie: { nom: "Économie", icone: CoinsIcon, mesures: "or par minute, CS par minute (pas pour le Support)." },
  Objectifs: { nom: "Objectifs", icone: FlameIcon, mesures: "dégâts aux objectifs par minute, tourelles, dragons et barons pris." },
  Utilite: { nom: "Utilité", icone: UsersIcon, mesures: "soins et boucliers posés par minute, secondes de contrôle infligé par minute." },
  Vision: { nom: "Vision", icone: EyeIcon, mesures: "score de vision par minute, balises posées et détruites par minute." },
  Survie: { nom: "Survie", icone: HeartPulseIcon, mesures: "morts par minute (moins vaut mieux)." },
};
export const ORDRE_DES_AXES = Object.keys(AXES) as Axe[];

/**
 * La note d'un joueur, dépliée sous sa ligne : son profil sur les axes mesurés, comparé à celui de l'adversaire du
 * même rôle, puis le calcul critère par critère. Ne montre que ce que l'API donne.
 */
export function NoteDuJoueur({
  joueur,
  impact,
  adversaire,
  side,
}: {
  joueur: Participant;
  impact: Impact;
  adversaire: Participant | null;
  side: Side;
}) {
  const face = impact.faceAFace;
  const axes = face ? [...face.axes].sort((a, b) => ORDRE_DES_AXES.indexOf(a.axe) - ORDRE_DES_AXES.indexOf(b.axe)) : [];
  const parScore = [...axes].sort((a, b) => b.score - a.score);
  const fort = parScore[0];
  const faible = parScore.length > 1 ? parScore.at(-1) : undefined;

  return (
    <section aria-label={`La note de ${joueur.prenom}`} className="scene deplie relative overflow-hidden rounded-b-lg bg-black">
      <PortraitJoueur large playerId={joueur.playerId} prenom={joueur.prenom} champion={joueur.championId} className="object-[50%_18%] opacity-70" />
      <span className="absolute inset-0 bg-linear-to-b from-black/40 to-black/85 md:bg-linear-to-r md:from-black/45 md:via-black/70 md:to-black/90" />
      <div className="relative flex flex-col gap-4 p-4 sm:p-5">
        <div className={cn("grid items-center gap-4", axes.length > 2 && "md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]")}>
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-4">
              {joueur.performance && <AnneauDeNote note={joueur.performance.note} className="size-22 rounded-full bg-black/70 [&_.titre]:text-4xl" />}
              <div>
                <p className="titre text-5xl">{joueur.prenom}</p>
                {joueur.place != null && (
                  <p className="mt-1 flex items-center gap-1.5 text-zinc-200">
                    {joueur.place === 1 && <CrownIcon aria-hidden className="size-4 text-or" />}
                    {joueur.place === 1 ? "Meilleure note de la game" : `${joueur.place}e note de la game`}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-7 gap-y-3">
              {fort && <Repere titre="Point fort" axe={fort} bien />}
              {faible && <Repere titre="À travailler" axe={faible} />}
            </div>
            <Button asChild variant="outline" className="self-start">
              <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.playerId) }}>
                Voir sa fiche
              </Link>
            </Button>
          </div>
          {axes.length > 2 && <Radar axes={axes} joueur={joueur} adversaire={adversaire} side={side} />}
        </div>
        <details className="rounded-lg bg-black/60">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 font-medium">Le calcul de la note</summary>
          <div className="grid gap-8 p-4 pt-2 lg:grid-cols-2">
            <Calcul joueur={joueur} impact={impact} />
            {face && <Comparaison joueur={joueur} adversaire={adversaire} face={face} axes={axes} />}
          </div>
        </details>
      </div>
    </section>
  );
}

function Repere({ titre, axe, bien = false }: { titre: string; axe: FaceAFace["axes"][number]; bien?: boolean }) {
  const { nom, icone: Icone } = AXES[axe.axe];
  return (
    <div className="flex items-center gap-3">
      <span className={cn("flex size-10 items-center justify-center rounded-lg", bien ? "bg-vert text-black" : "bg-white/12")}>
        <Icone aria-hidden className="size-5" />
      </span>
      <div>
        <p className="text-sm text-zinc-300">{titre}</p>
        <p className="titre text-2xl">
          {nom} <span className={bien ? "text-vert" : "text-zinc-300"}>{axe.score}</span>
        </p>
      </div>
    </div>
  );
}

const RAYON = 104;
const CX = 210;
const CY = 150;

/** Le profil du joueur en toile d'araignée, un sommet par axe mesuré, et celui de son adversaire en pointillés. */
function Radar({ axes, joueur, adversaire, side }: { axes: FaceAFace["axes"]; joueur: Participant; adversaire: Participant | null; side: Side }) {
  const angle = (i: number) => (i * 2 * Math.PI) / axes.length;
  const point = (i: number, r: number): [number, number] => [CX + Math.sin(angle(i)) * r, CY - Math.cos(angle(i)) * r];
  const forme = (valeurs: number[]) => valeurs.map((n, i) => point(i, (n / 100) * RAYON).map((v) => v.toFixed(1)).join(",")).join(" ");
  const scores = axes.map((a) => a.score);
  const rouge = side === "red";
  const face = adversaire?.prenom ?? "l'adversaire";

  return (
    <figure>
      <svg
        viewBox="0 0 420 300"
        role="img"
        aria-label={axes.map((a) => `${AXES[a.axe].nom} : ${a.score} contre ${a.scoreAdversaire}`).join(", ")}
        className="mx-auto w-full max-w-lg"
      >
        {[1, 0.75, 0.5, 0.25].map((k) => (
          <polygon key={k} points={forme(axes.map(() => k * 100))} fillOpacity="0.75" strokeOpacity={k === 1 ? 0.35 : 0.13} className={cn("stroke-white", k === 1 ? "fill-fond" : "fill-none")} />
        ))}
        {axes.map((a, i) => {
          const [x, y] = point(i, RAYON);
          return <line key={a.axe} x1={CX} y1={CY} x2={x} y2={y} strokeOpacity="0.13" className="stroke-white" />;
        })}
        <polygon points={forme(axes.map((a) => a.scoreAdversaire))} strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" className="fill-none stroke-zinc-300" />
        <g className={cn("eclot", rouge ? "fill-rouge stroke-rouge" : "fill-bleu stroke-bleu")}>
          <polygon points={forme(scores)} fillOpacity="0.4" strokeWidth="3" strokeLinejoin="round" />
          {scores.map((n, i) => {
            const [x, y] = point(i, (n / 100) * RAYON);
            return <circle key={axes[i]!.axe} cx={x} cy={y} r="4.5" strokeWidth="2" className="stroke-fond" />;
          })}
        </g>
        {axes.map((a, i) => {
          const [x, y] = point(i, RAYON + 14);
          const cote = Math.sin(angle(i));
          const milieu = Math.abs(cote) < 0.1;
          const haut = y < CY;
          return (
            <text key={a.axe} x={x} y={milieu ? y + (haut ? -4 : 14) : y + 1} textAnchor={milieu ? "middle" : cote > 0 ? "start" : "end"} className="fill-zinc-200 text-[14px]">
              {AXES[a.axe].nom}
              <tspan {...(milieu ? { dx: 5 } : { x, dy: 22 })} className="titre fill-white text-[23px]">
                {a.score}
              </tspan>
            </text>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span className={cn("h-1 w-5 rounded-full", rouge ? "bg-rouge" : "bg-bleu")} />
          {joueur.prenom}
        </span>
        <span className="flex items-center gap-2 text-zinc-300">
          <span className="w-5 border-t-2 border-dashed border-zinc-300" />
          {face}, en face
        </span>
      </figcaption>
    </figure>
  );
}

/** Les critères de la note, par groupe : valeur, score et points. */
function Calcul({ joueur, impact }: { joueur: Participant; impact: Impact }) {
  const role = posteLabel(joueur.performance?.role ?? joueur.details?.role ?? joueur.stats?.position);
  const groupes = ORDRE.flatMap((g) => impact.sousScores.filter((s) => s.groupe === g));
  const nomDuGroupe = (g: Groupe) => (g === "Role" ? (role ?? "Rôle") : NOMS_DE_GROUPE[g]);
  if (groupes.length === 0) return <p className="text-zinc-300">Aucun critère mesuré pour ce joueur dans cette game.</p>;
  return (
    <Tabs defaultValue={groupes[0]!.groupe} className="min-w-0">
      <TabsList>
        {groupes.map((g) => (
          <TabsTrigger key={g.groupe} value={g.groupe} className="px-2.5">
            {nomDuGroupe(g.groupe)}
          </TabsTrigger>
        ))}
      </TabsList>
      {groupes.map((g) => (
        <TabsContent key={g.groupe} value={g.groupe}>
          <p className="flex items-center gap-3 py-2">
            <span role="img" aria-label={`Lettre ${g.lettre}`} className="titre text-4xl">
              {g.lettre}
            </span>
            <span>{pointsLabel(g.points)} points</span>
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-normal">Critère</TableHead>
                <TableHead className="text-right">Valeur</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead className="text-right">Points</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {g.lignes.map((l) => (
                <TableRow key={l.critere}>
                  <TableCell className="whitespace-normal">{CRITERES[l.critere].nom}</TableCell>
                  <TableCell className="chiffre text-right">{valeurLabel(l.valeur, CRITERES[l.critere].format)}</TableCell>
                  <TableCell className="chiffre text-right">{l.score}</TableCell>
                  <TableCell className="chiffre text-right font-semibold">{pointsLabel(l.points)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Le face-à-face axe par axe avec l'adversaire du même rôle, et d'où vient chaque axe. */
function Comparaison({ joueur, adversaire, face, axes }: { joueur: Participant; adversaire: Participant | null; face: FaceAFace; axes: FaceAFace["axes"] }) {
  const nomAdversaire = adversaire?.prenom ?? "l'adversaire";
  const role = posteLabel(joueur.performance?.role ?? joueur.details?.role ?? joueur.stats?.position);
  const roleEnFace = posteLabel(face.role) ?? role;
  return (
    <section aria-label="Face-à-face" className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3>{`${joueur.prenom}${role ? ` (${role})` : ""} contre ${nomAdversaire}${roleEnFace ? ` (${roleEnFace})` : ""}`}</h3>
        <span className="titre text-3xl">{`${face.axesGagnes} – ${face.axesPerdus}`}</span>
      </header>
      <ul className="flex flex-col gap-3">
        {axes.map((a) => (
          <li key={a.axe} aria-label={AXES[a.axe].nom} className="flex flex-col gap-1">
            <span className="flex justify-between gap-2">
              <span className="font-medium">{AXES[a.axe].nom}</span>
              <span className="chiffre">
                {a.score} <span className={a.ecart >= 0 ? "text-vert" : "text-rouge"}>({a.ecart > 0 ? `+${a.ecart}` : a.ecart})</span>
              </span>
            </span>
            <progress
              aria-label={`${joueur.prenom} : ${a.score}`}
              value={a.score}
              max={100}
              className="h-2 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-white [&::-webkit-progress-bar]:bg-white/15 [&::-webkit-progress-value]:bg-white"
            />
            <progress
              aria-label={`${nomAdversaire} : ${a.scoreAdversaire}`}
              value={a.scoreAdversaire}
              max={100}
              className="h-1 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-white/45 [&::-webkit-progress-bar]:bg-white/15 [&::-webkit-progress-value]:bg-white/45"
            />
            <span className="text-sm text-zinc-300">Mesuré sur : {AXES[a.axe].mesures}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

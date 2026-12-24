import { CoinsIcon, CrosshairIcon, EyeIcon, GemIcon, SearchIcon, SparklesIcon, StarIcon, SwordsIcon, TargetIcon, Undo2Icon, UserIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Confirmer } from "@/components/confirmer";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CHAMPS, corpsDeCorrection, normaliser, SECTIONS, valeurCourante, valeurOrigine } from "@/lib/champs-corrigeables";
import { trierParRole } from "@/lib/game";
import { cn } from "@/lib/utils";
import { CaseDeStat } from "./case-de-stat";
import { Pied, type Retour } from "./pied";
import { useCatalogue } from "./use-catalogue";
import { useRelire } from "./use-relire";

type Recap = Schemas["GameRecapResponse"];
type Participant = Recap["teamA"][number];
type Brouillon = Record<string, string>;

const ICONES: Record<string, ReactNode> = {
  Identité: <UserIcon />,
  Combat: <SwordsIcon />,
  "Farm et or": <CoinsIcon />,
  Dégâts: <CrosshairIcon />,
  Vision: <EyeIcon />,
  Objectifs: <TargetIcon />,
  Objets: <GemIcon />,
  Runes: <SparklesIcon />,
  Note: <StarIcon />,
};

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/** Les stats des dix joueurs côte à côte, une section à la fois, modifiables sur place. */
export function OngletStats({ game, onFermer, onSale }: { game: Recap; onFermer: () => void; onSale: (sale: boolean) => void }) {
  const relire = useRelire();
  const catalogue = useCatalogue();
  const [section, setSection] = useState("Combat");
  const [recherche, setRecherche] = useState("");
  const [brouillons, setBrouillons] = useState<Record<number, Brouillon>>({});
  const [retour, setRetour] = useState<Retour>(null);
  const [occupe, setOccupe] = useState(false);
  const [toutRemettre, setToutRemettre] = useState(false);
  const corriger = $api.useMutation("put", "/games/{id}/players/{playerId}/corrections");
  const annuler = $api.useMutation("delete", "/games/{id}/players/{playerId}/corrections/{champ}");

  const equipes = [
    { nom: "A", bleu: game.teamASide.toLowerCase() === "blue", joueurs: trierParRole(game.teamA) },
    { nom: "B", bleu: game.teamBSide.toLowerCase() === "blue", joueurs: trierParRole(game.teamB) },
  ];
  const joueurs = equipes.flatMap((e) => e.joueurs);

  const valeur = (p: Participant, nom: string) => brouillons[p.playerId]?.[nom] ?? valeurCourante(p, nom);
  const change = (p: Participant, nom: string) => valeur(p, nom) !== valeurCourante(p, nom);
  const corrige = (p: Participant, nom: string) => p.champsCorriges.includes(nom);
  const vide = (p: Participant, nom: string) => change(p, nom) && valeur(p, nom).trim() === "";
  const compter = (test: (p: Participant, nom: string) => boolean, champs = CHAMPS) =>
    joueurs.reduce((n, p) => n + champs.filter((c) => test(p, c.nom)).length, 0);

  const changements = compter(change);
  const vides = compter(vide);
  const corrections = compter(corrige);
  const sale = changements > 0;
  useEffect(() => {
    onSale(sale);
    return () => onSale(false);
  }, [sale, onSale]);

  const saisir = (p: Participant, nom: string, v: string) => {
    setRetour(null);
    setBrouillons((tous) => ({ ...tous, [p.playerId]: { ...tous[p.playerId], [nom]: v } }));
  };
  const oublier = (p: Participant, nom: string) =>
    setBrouillons((tous) => ({ ...tous, [p.playerId]: Object.fromEntries(Object.entries(tous[p.playerId] ?? {}).filter(([k]) => k !== nom)) }));

  /** Un appel par joueur ou par champ : ce qui est passé avant une erreur reste enregistré, et la page est relue. */
  const enchainer = async (action: () => Promise<void>, texte: string) => {
    setRetour(null);
    setOccupe(true);
    try {
      await action();
      setRetour({ type: "ok", texte });
    } catch (erreur) {
      setRetour({ type: "erreur", erreur });
    } finally {
      await relire();
      setOccupe(false);
    }
  };
  const enregistrer = () =>
    enchainer(async () => {
      for (const p of joueurs) {
        const corps = corpsDeCorrection(p, brouillons[p.playerId] ?? {});
        if (!corps) continue;
        await corriger.mutateAsync({ params: { path: { id: game.id, playerId: p.playerId } }, body: corps });
        setBrouillons((tous) => ({ ...tous, [p.playerId]: {} }));
      }
    }, "Enregistré.");
  const effacer = async (p: Participant, champ: string) => {
    await annuler.mutateAsync({ params: { path: { id: game.id, playerId: p.playerId, champ } } });
    oublier(p, champ);
  };
  const toutEffacer = () =>
    enchainer(async () => {
      for (const p of joueurs) for (const champ of p.champsCorriges) await effacer(p, champ);
      setBrouillons({});
    }, "Les valeurs du Companion sont rétablies.");

  const terme = normaliser(recherche.trim());
  const colonnes = CHAMPS.filter((c) => (terme ? normaliser(c.label).includes(terme) : c.section === section));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Sections" className="flex flex-wrap gap-1 lg:flex-col">
          <label className="relative mb-1 w-full">
            <SearchIcon aria-hidden className="absolute top-3.5 left-3 size-4 text-doux" />
            <Input
              type="search"
              aria-label="Chercher une stat"
              placeholder="Chercher une stat"
              className="pl-9"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </label>
          {SECTIONS.map((s) => {
            const n = compter((p, nom) => corrige(p, nom) || change(p, nom), CHAMPS.filter((c) => c.section === s));
            return (
              <button
                key={s}
                type="button"
                aria-current={!terme && s === section ? "true" : undefined}
                onClick={() => {
                  setSection(s);
                  setRecherche("");
                }}
                className="seg flex items-center gap-2.5 text-left [&_svg]:size-4.5"
              >
                {ICONES[s]}
                <span className="flex-1">{s}</span>
                {n > 0 && (
                  <span title="Valeurs corrigées" className="chiffre rounded-full bg-or px-1.5 text-xs font-bold text-black">
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {colonnes.length === 0 ? (
          <p className="text-doux">Aucune stat ne correspond.</p>
        ) : (
          <div className="max-h-[56vh] overflow-auto">
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="sticky top-0 left-0 z-20 bg-plan">
                    <span className="sr-only">Joueur</span>
                  </th>
                  {colonnes.map((c) => (
                    <th key={c.nom} scope="col" className="sticky top-0 z-10 bg-plan px-1 pb-2 align-bottom text-xs leading-tight font-medium text-doux">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              {equipes.map((e) => (
                <tbody key={e.nom}>
                  <tr>
                    <th scope="rowgroup" colSpan={colonnes.length + 1} className={cn("titre pt-3 pb-1 text-left text-2xl", e.bleu ? "text-bleu" : "text-rouge")}>
                      Équipe {e.nom}
                    </th>
                  </tr>
                  {e.joueurs.map((p) => (
                    <tr key={p.playerId}>
                      <th scope="row" className="sticky left-0 z-10 bg-plan pr-4 text-left font-medium">
                        <span className="flex h-13 items-center gap-2.5">
                          <span className="relative size-9 shrink-0 overflow-hidden rounded-md">
                            <PortraitJoueur playerId={p.playerId} prenom={p.prenom} champion={valeur(p, "champion") || null} />
                          </span>
                          {p.prenom}
                        </span>
                      </th>
                      {colonnes.map((c) => (
                        <CaseDeStat
                          key={c.nom}
                          champ={c}
                          prenom={p.prenom}
                          valeur={valeur(p, c.nom)}
                          origine={valeurOrigine(p, c.nom)}
                          modifie={corrige(p, c.nom) || change(p, c.nom)}
                          vide={vide(p, c.nom)}
                          entrees={catalogue[c.type]}
                          occupe={occupe}
                          onChange={(v) => saisir(p, c.nom, v)}
                          onRetablir={() => (corrige(p, c.nom) ? void enchainer(() => effacer(p, c.nom), "Valeur du Companion rétablie.") : oublier(p, c.nom))}
                        />
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </div>

      <Pied
        info={
          vides > 0
            ? `${pluriel(vides, "case vide", "cases vides")} à remplir`
            : sale
              ? `${pluriel(changements, "changement", "changements")} à enregistrer`
              : corrections > 0
                ? `${pluriel(corrections, "valeur corrigée", "valeurs corrigées")} sur cette game`
                : undefined
        }
        retour={retour}
      >
        {corrections > 0 && (
          <Button variant="ghost" disabled={occupe} onClick={() => setToutRemettre(true)}>
            <Undo2Icon />
            Tout remettre comme le Companion
          </Button>
        )}
        <Button variant="outline" onClick={onFermer}>
          Fermer
        </Button>
        <Button disabled={!sale || vides > 0 || occupe} onClick={() => void enregistrer()}>
          Enregistrer les stats
        </Button>
      </Pied>
      {toutRemettre && (
        <Confirmer
          titre="Tout remettre ?"
          texte={`${pluriel(corrections, "valeur corrigée revient", "valeurs corrigées reviennent")} à ce que le Companion a envoyé.`}
          bouton="Tout remettre"
          onNon={() => setToutRemettre(false)}
          onOui={() => {
            setToutRemettre(false);
            void toutEffacer();
          }}
        />
      )}
    </div>
  );
}

import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { LIEN_DE_RIFT_VOICE, LIEN_DU_COMPANION } from "@/lib/liens";

/**
 * Un sujet du Tutoriel. Pour en ajouter un, ajouter une entrée à `sujets` (en bas de ce fichier) :
 * la page, l'étiquette « En test » et la mise en page sont déjà prises en charge.
 */
export interface Sujet {
  id: string;
  titre: string;
  /** Affiche l'étiquette « En test » : utilisable, mais pas encore éprouvé en vrai. */
  enTest?: boolean;
  corps: ReactNode;
}

/** Les trois blocs d'un sujet : à quoi ça sert, pourquoi, comment ça marche. */
export function TroisBlocs({ aQuoiCaSert, pourquoi, comment }: { aQuoiCaSert: ReactNode; pourquoi: ReactNode; comment: ReactNode }) {
  const blocs = [
    ["À quoi ça sert", aQuoiCaSert],
    ["Pourquoi", pourquoi],
    ["Comment ça marche", comment],
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      {blocs.map(([titre, texte]) => (
        <div key={titre}>
          <h3 className="font-semibold">{titre}</h3>
          <div className="mt-1 max-w-prose text-zinc-300">{texte}</div>
        </div>
      ))}
    </div>
  );
}

/** Un sujet replié : le titre reste visible, le détail s'ouvre au clic. */
export function SujetDuTutoriel({ sujet }: { sujet: Sujet }) {
  const titreId = `tutoriel-${sujet.id}`;
  return (
    <section aria-labelledby={titreId} id={sujet.id}>
      <details className="group rounded-xl bg-plan open:pb-5">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-5 [&::-webkit-details-marker]:hidden">
          <h2 id={titreId} className="titre flex-1 text-3xl">
            {sujet.titre}
          </h2>
          {sujet.enTest && <Badge variant="secondary">En test</Badge>}
          <ChevronDownIcon aria-hidden className="size-5 text-doux transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-5">{sujet.corps}</div>
      </details>
    </section>
  );
}

const roles: [string, string][] = [
  ["Joueur", "Une personne qui joue les customs, identifiée par son compte Riot. Elle peut lier son compte Discord pour retrouver ses stats."],
  ["Capitaine", "Le joueur qui mène une Équipe dans la Draft et dans la Draft de champions, avec son Lien capitaine."],
  ["Organisateur", "Celui qui ouvre la Soirée, crée la Série et la pilote jusqu'au bout."],
  ["Administrateur", "Un Utilisateur qui corrige les games, fixe les costs et les peaks, et gère les clips."],
  ["Spectateur", "Un membre du serveur Discord qui regarde sans jouer : il fait des pronostics et vote pour LA GROSSE MERDE."],
];

/** Le barème de l'API (MMRCalculationService) : le cost de départ selon le rang SoloQ. */
const COST_DE_DEPART: [string, number][] = [
  ["Non classé, Iron, Bronze", 1],
  ["Silver, Gold", 2],
  ["Platinum", 3],
  ["Emerald, Diamond", 4],
  ["Master", 5],
  ["Grandmaster, Challenger", 6],
];

/** Les sujets, dans l'ordre d'affichage. */
export const sujets: Sujet[] = [
  {
    id: "qui-est-quoi",
    titre: "Qui est quoi",
    corps: (
      <dl className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {roles.map(([role, definition]) => (
          <div key={role}>
            <dt className="font-semibold">{role}</dt>
            <dd className="text-zinc-300">{definition}</dd>
          </div>
        ))}
      </dl>
    ),
  },
  {
    id: "cost",
    titre: "Comment est calculé le cost ?",
    corps: (
      <div className="flex max-w-prose flex-col gap-4 text-zinc-300">
        <p>Le cost va de 1 (D) à 6 (SS). Il part de ton rang SoloQ, puis ce sont tes customs qui le font bouger, d'un point au plus par mois.</p>
        <div>
          <h3 className="font-semibold text-foreground">Ton cost de départ</h3>
          <p className="mt-1">La première fois, il vient de ton rang SoloQ actuel, pas de ton peak :</p>
          <dl className="mt-2 flex max-w-xs flex-col gap-1">
            {COST_DE_DEPART.map(([rangs, cost]) => (
              <div key={cost} className="flex justify-between gap-4">
                <dt>{rangs}</dt>
                <dd className="font-semibold text-foreground">{cost}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2">Ensuite, chaque mois repart du cost du mois d'avant : il n'est jamais remis à zéro. Un administrateur peut aussi le fixer à la main.</p>
        </div>
        <div>
          <h3 className="font-semibold text-foreground">Ce qui le fait bouger</h3>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
            <li>Ta note moyenne du mois, sur 100 : jusqu'à 0,7 point en plus ou en moins. À 50, elle ne change rien.</li>
            <li>Tes victoires du mois : jusqu'à 0,3 point en plus ou en moins. À 50 % de victoires, elles ne changent rien.</li>
          </ul>
          <p className="mt-2">Bien jouer compte donc plus que gagner. La note regarde entre autres le KDA, les CS, les dégâts, l'or, la vision et la victoire, selon ton rôle.</p>
        </div>
        <div>
          <h3 className="font-semibold text-foreground">Quand il bouge</h3>
          <p className="mt-1">À partir de 5 games terminées dans le mois, puis après chaque game. Il faut au moins une game avec les stats du Companion : sans note, il ne bouge pas.</p>
        </div>
        <div>
          <h3 className="font-semibold text-foreground">Un exemple</h3>
          <p className="mt-1">Tu commences le mois à 3, avec 70 de note moyenne et 4 victoires sur 5 : 3 + 0,28 + 0,18 = 3,46, arrondi à 3,5.</p>
        </div>
      </div>
    ),
  },
  {
    id: "lancer-une-game",
    titre: "Lancer une game",
    corps: (
      <TroisBlocs
        aQuoiCaSert="Passer des équipes formées à une game en cours : les Capitaines draftent les champions, puis la game démarre toute seule."
        pourquoi="Les Capitaines mènent leur Équipe sans passer par l'organisateur, et personne n'a de bouton à presser pour lancer la partie."
        comment="L'organisateur forme les équipes et désigne un Capitaine par Équipe dans le Picker (étape « Capitaines »). Chaque Capitaine reçoit son lien, l'ouvre, puis se déclare « prêt » : quand les deux le sont, la Draft de champions démarre. Pendant la draft, un Capitaine peut demander un Reset (l'autre doit accepter sous 60 s) ou demander une pause (l'autre doit l'accepter sous 60 s ; une seule par Capitaine, 5 minutes au plus ; reprendre avant demande aussi son accord). Au dernier pick, la game démarre automatiquement. « Prêt » vaut pour chaque game de la Série : après une game, les Capitaines se redéclarent prêts pour la suivante, et l'Espace organisateur n'a rien à lancer."
      />
    ),
  },
  {
    id: "companion",
    titre: "Companion",
    corps: (
      <TroisBlocs
        aQuoiCaSert="Le Companion est une petite app PC qui lit les stats de fin de game dans le client LoL et les envoie à Shameless. Il ne sert que pour les customs 5v5, et seulement sous Windows 10 ou 11."
        pourquoi="Les stats sont celles du jeu, sans saisie à la main, et les classements restent justes. Un seul joueur équipé par game suffit."
        comment={
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>
              Télécharge le Companion (Windows 10 ou 11 seulement) :{" "}
              <a className="font-medium text-foreground underline" href={LIEN_DU_COMPANION}>
                Télécharger le Companion
              </a>
              , puis lance le fichier shameless-companion.exe. Le même bouton est dans l'Écran de préparation de la Série.
            </li>
            <li>
              Windows peut afficher « Windows a protégé votre ordinateur » avec un éditeur inconnu : le fichier n'est pas signé. Clique sur
              Informations complémentaires, puis sur Exécuter quand même.
            </li>
            <li>
              Clique sur Se connecter avec Discord : c'est à faire une seule fois. Il te relie à ta fiche grâce à ton compte LoL.
            </li>
            <li>
              Ouvre LoL : l'app trouve toute seule la Série où tu joues et affiche Prêt. Lance la game normalement, le rapport part tout seul à
              la fin de la partie. Pour les Séries suivantes, il n'y a rien à refaire.
            </li>
            <li>
              Si l'envoi échoue, l'app propose d'ouvrir un Fichier de Rapport. Donne-le à un Superadministrateur ou Administrateur (l'app affiche
              leurs pseudos) : il l'importe sur le site à ta place.
            </li>
          </ol>
        }
      />
    ),
  },
  {
    id: "rift-voice",
    titre: "Rift Voice",
    enTest: true,
    corps: (
      <>
        <TroisBlocs
          aQuoiCaSert="Rift Voice est un chat vocal de proximité pour les customs : plus un champion est près du tien sur la carte, plus tu entends son joueur, allié ou ennemi. C'est une app à part, seulement sous Windows 10 ou 11."
          pourquoi="Pour rendre les customs plus vivants : les rencontres en jeu deviennent des conversations."
          comment={
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              <li>
                Chaque joueur qui veut parler le télécharge :{" "}
                <a className="font-medium text-foreground underline" href={LIEN_DE_RIFT_VOICE}>
                  Télécharger Rift Voice
                </a>
                . Il n'y a rien à installer et pas de compte à créer : l'app te reconnaît à ton compte LoL.
              </li>
              <li>Choisis ton micro, puis comment tu parles : en gardant une touche appuyée (V par défaut) ou dès que tu parles.</li>
              <li>Rejoins la custom : l'app montre qui a Rift Voice dans le lobby, se connecte au chargement de la game et se coupe à la fin.</li>
              <li>
                Dans la game, tu entends à plein volume de près, puis de moins en moins, et plus rien au-delà de la portée de vision d'un champion.
                Coupez votre vocal Discord, sinon vous vous entendez partout.
              </li>
              <li>Si l'app ne trouve pas ta position, ouvre ses réglages, clique sur Recalibrate et place le cadre sur ta minimap.</li>
            </ol>
          }
        />
        <p className="mt-4 max-w-prose text-zinc-300">À savoir : un ennemi caché tout près, dans un buisson ou le brouillard, s'entend aussi. La position est lue sur la minimap, elle peut se tromper quand plusieurs champions se superposent. Les voix passent en direct entre les joueurs, qui peuvent donc voir ton adresse IP.</p>
      </>
    ),
  },
];

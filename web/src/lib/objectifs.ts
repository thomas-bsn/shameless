import type { Cote, EvenementDeReplay } from "@/lib/replay";

interface Element {
  dragon: string;
  ame: string;
  /** Son nom de fichier chez Riot. */
  icone: string;
  couleur: number;
}

export const ELEMENTS: Partial<Record<string, Element>> = {
  fire: { dragon: "Dragon infernal", ame: "Âme infernale", icone: "infernal", couleur: 0xff7a3d },
  water: { dragon: "Dragon des océans", ame: "Âme des océans", icone: "ocean", couleur: 0x35c9c0 },
  earth: { dragon: "Dragon des montagnes", ame: "Âme des montagnes", icone: "mountain", couleur: 0xc79a5b },
  air: { dragon: "Dragon des nuages", ame: "Âme des nuages", icone: "cloud", couleur: 0xcfe3ee },
  hextech: { dragon: "Dragon hextech", ame: "Âme hextech", icone: "hextech", couleur: 0x58b7ff },
  chemtech: { dragon: "Dragon techno-chimique", ame: "Âme techno-chimique", icone: "chemtech", couleur: 0x9bd23c },
  elder: { dragon: "Dragon ancestral", ame: "", icone: "elder", couleur: 0xe9f2ff },
};

const NOMS_DE_DETAIL: Record<string, string> = {
  dragon: "Dragon",
  baron: "Baron",
  herald: "Héraut",
  grubs: "Larves du Néant",
  atakhan: "Atakhan",
  tour: "Tourelle",
  inhibiteur: "Inhibiteur",
};
export const nomDuDetail = (detail: string | null) => NOMS_DE_DETAIL[detail ?? ""] ?? "Objectif";

const POUR_L_AME = 4;

export interface Dragons {
  /** Ses dragons élémentaires, dans l'ordre ; null pour un dragon d'élément inconnu. */
  pris: (string | null)[];
  ancestraux: number;
  /** Il ne lui en manque qu'un, et personne n'a encore l'âme. */
  pointDAme: boolean;
  /** L'élément de son âme : celui de son quatrième dragon. */
  ame: string | null;
}

/** Les dragons d'une équipe à l'instant t. Un dragon d'élément inconnu peut être un ancestral : on n'annonce alors plus rien sur l'âme. */
export function dragonsA(evenements: EvenementDeReplay[], side: Cote, t: number): Dragons {
  const tous = evenements.filter((e) => e.detail === "dragon" && e.t <= t);
  const elementaires = (camp: string) => tous.filter((e) => e.side === camp && e.element !== "elder").map((e) => e.element);
  const pris = elementaires(side);
  const surs = !pris.includes(null);
  const prise = elementaires(side === "blue" ? "red" : "blue").length >= POUR_L_AME;
  return {
    pris,
    ancestraux: tous.filter((e) => e.side === side && e.element === "elder").length,
    pointDAme: surs && !prise && pris.length === POUR_L_AME - 1,
    ame: surs && !prise ? (pris[POUR_L_AME - 1] ?? null) : null,
  };
}

/** Vrai si ce dragon donne l'âme à son équipe. */
export const donneLAme = (evenements: EvenementDeReplay[], e: EvenementDeReplay) =>
  e.detail === "dragon" && (e.side === "blue" || e.side === "red") && dragonsA(evenements, e.side, e.t).ame !== null && dragonsA(evenements, e.side, e.t - 1).ame === null;

/** Combien de larves cette équipe a prises, celle-ci comprise. */
export const larvesA = (evenements: EvenementDeReplay[], side: string | null, t: number) => evenements.filter((e) => e.detail === "grubs" && e.side === side && e.t <= t).length;

/** Le nom complet d'une prise : le dragon porte son élément. */
export const nomDeLaPrise = ({ detail, element }: Pick<EvenementDeReplay, "detail" | "element">) => (detail === "dragon" && ELEMENTS[element ?? ""]?.dragon) || nomDuDetail(detail);

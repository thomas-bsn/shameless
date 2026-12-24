import { useMemo } from "react";
import { $api, type Schemas } from "@/api/client";
import type { TypeDeChamp } from "@/lib/champs-corrigeables";
import { useChampions } from "@/lib/draft-champions-queries";

/** Un choix : son identifiant en texte, comme la case du formulaire. */
export type EntreeDuCatalogue = { id: string; name: string; iconUrl: string };

/** Les choix d'un type de champ tels que Data Dragon les nomme. */
export type Catalogue = Partial<Record<TypeDeChamp, EntreeDuCatalogue[]>>;

const enTexte = (l: { id: number; name: string; iconUrl: string }[]): EntreeDuCatalogue[] => l.map((e) => ({ ...e, id: String(e.id) }));

const enListes = (c: Schemas["CatalogueDeJeu"]): Catalogue => ({
  objet: enTexte(c.objets),
  sort: enTexte(c.sorts),
  rune: enTexte(c.arbres.flatMap((a) => a.runes)),
  arbre: enTexte(c.arbres),
});

/**
 * Le catalogue de jeu (noms et icônes). Une liste indisponible (503) ou en chargement manque, et ses cases
 * retombent sur une saisie de l'identifiant.
 */
export function useCatalogue(): Catalogue {
  const jeu = $api.useQuery("get", "/catalogue", undefined, { staleTime: Infinity, retry: 1 }).data;
  const champions = useChampions().data;
  return useMemo(
    () => ({
      ...(jeu && enListes(jeu)),
      ...(champions && { champion: champions.map((c) => ({ id: c.id, name: c.name, iconUrl: c.imageUrl })) }),
    }),
    [jeu, champions],
  );
}

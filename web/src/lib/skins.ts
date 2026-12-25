import { queryOptions } from "@tanstack/react-query";
import type { Schemas } from "@/api/client";

export type Skin = { num: number; name: string; parentSkin?: number };

/** Les skins d'un champion, lus chez Data Dragon (même version que sa vignette) ; les chromas n'ont pas d'illustration. */
export const skinsQuery = (champion: Schemas["ChampionResponse"]) => {
  const version = /\/cdn\/([^/]+)\//.exec(champion.imageUrl)?.[1];
  return queryOptions({
    queryKey: ["skins", version, champion.id],
    staleTime: Infinity,
    queryFn: async (): Promise<Skin[]> => {
      const reponse = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/fr_FR/champion/${champion.id}.json`);
      if (!reponse.ok) throw new Error("Les skins de ce champion n'ont pas pu être lus.");
      const { data } = (await reponse.json()) as { data: Record<string, { skins: Skin[] }> };
      return data[champion.id]!.skins.filter((s) => s.parentSkin === undefined);
    },
  });
};

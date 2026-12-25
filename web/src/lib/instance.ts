import { queryOptions } from "@tanstack/react-query";
import { fetchClient } from "@/api/client";

/** Ce que l'Instance dit à tout le monde (ADR 0027). Sans réponse, le site se comporte comme un site privé. */
export const instanceQuery = queryOptions({
  queryKey: ["instance"],
  queryFn: async () => {
    const { data } = await fetchClient.GET("/instance").catch(() => ({ data: undefined }));
    return data ?? { sitePublic: false, fondEnClips: true, theme: "Aucun" as const };
  },
  staleTime: 5 * 60_000,
});

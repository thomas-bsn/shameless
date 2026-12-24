import { useMemo } from "react";
import { $api, type Schemas } from "@/api/client";

/** Tous les Joueurs par id : de quoi donner un visage (champion favori, photo) à un joueur d'une Équipe ou d'un classement. */
export function useJoueurs(): ReadonlyMap<number, Schemas["PlayerDto"]> {
  const { data } = $api.useQuery("get", "/players", undefined, { staleTime: 60_000 });
  return useMemo(() => new Map((data ?? []).map((p) => [p.id, p])), [data]);
}

import { $api } from "@/api/client";

/**
 * Ce qui attend un Administrateur : les games sans résultat et les Rapports en revue. La game d'une Série en cours
 * est affichée pour pouvoir saisir son résultat, mais ne compte pas : elle se joue peut-être encore.
 */
export function useATraiter({ enabled = true }: { enabled?: boolean } = {}) {
  const attente = $api.useQuery("get", "/games/pending", {}, { enabled });
  const actives = $api.useQuery("get", "/series/active", {}, { enabled });
  const games = attente.data ?? [];
  const series = actives.data?.series ?? [];
  const rapports = series.flatMap((s) =>
    s.games.flatMap((g, i) => (g.rapportEnRevue ? [{ revue: g.rapportEnRevue, numero: i + 1, seriesId: s.seriesId }] : [])),
  );
  const enRetard = games.filter((g) => !series.some((s) => s.seriesId === g.seriesId));
  return {
    games: [...enRetard, ...games.filter((g) => !enRetard.includes(g))],
    series,
    rapports,
    total: enRetard.length + rapports.length,
    isPending: attente.isPending || actives.isPending,
    error: attente.error ?? actives.error,
  };
}

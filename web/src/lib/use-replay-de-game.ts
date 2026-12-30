import { $api } from "@/api/client";

/** D'où lire le replay : la game elle-même, une game de test, ou un lien public (le visiteur n'a pas d'autre accès). */
export interface SourceDuReplay {
  gameId: number;
  testId?: number;
  lien?: string;
}

/** Le replay d'une game. Les onglets Replay et Heatmap le partagent : il n'est téléchargé qu'une fois. */
export function useReplayDeGame({ gameId, testId, lien }: SourceDuReplay) {
  const options = { retry: false, staleTime: Infinity } as const;
  const deLaGame = $api.useQuery("get", "/games/{id}/replay", { params: { path: { id: gameId } } }, { ...options, enabled: testId == null && lien == null });
  const duTest = $api.useQuery("get", "/tests/{id}/replay", { params: { path: { id: testId ?? 0 } } }, { ...options, enabled: testId != null && lien == null });
  const duLien = $api.useQuery("get", "/tests/publiques/{lien}/replay", { params: { path: { lien: lien ?? "" } } }, { ...options, enabled: testId != null && lien != null });
  const publique = $api.useQuery("get", "/partage/games/{lien}/replay", { params: { path: { lien: lien ?? "" } } }, { ...options, enabled: testId == null && lien != null });
  if (lien != null) return testId != null ? duLien : publique;
  return testId != null ? duTest : deLaGame;
}

import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { mockApi, problem } from "@/test/api";
import { ORIGINE_VIDE, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";
import { replayInvente } from "@/test/replay-invente";

const participant = (playerId: number): Schemas["GameHistoryParticipantDto"] => ({
  playerId, prenom: `Joueur${playerId}`, riotId: `Joueur${playerId}#EUW`, avatarUrl: null, rankTier: null, rankDivision: null, cost: 3,
  championId: null, stats: null, performance: null, champsCorriges: [], details: null, place: null, badge: null, impact: null, ...ORIGINE_VIDE,
});

const game: Schemas["GameRecapResponse"] = {
  id: 42, seriesId: null, gameNumber: 1, bestOf: 1, status: "completed", playedAt: "2026-10-16T20:30:00Z", completedAt: "2026-10-16T21:05:00Z",
  modifieeParAdminLe: null, teamASide: "blue", teamBSide: "red", winner: "B", teamAWins: 0, teamBWins: 1, seriesOutcome: "Gagnee", riotMatchId: "EUW1_1",
  match: null, teamAObjectifs: null, teamBObjectifs: null, chronologie: null, teamA: [participant(1)], teamB: [participant(2)],
};

type Reponses = Parameters<typeof mockApi>[0];

async function ouvrir(replay: Reponses[string]) {
  const api = mockApi({ "GET /auth/me": user(), "GET /games/42": game, "GET /games/42/replay": replay });
  renderApp("/games/42");
  await userEvent.click(await screen.findByRole("tab", { name: "Replay" }));
  return api;
}
/** Attend la carte à plat : en remplaçant la 3D, elle recrée ce qui est posé dessus. */
async function ouvrirLeLecteur(replay = replayInvente) {
  await ouvrir(replay);
  await screen.findByText(/Carte à plat/, {}, { timeout: 8000 });
}
const curseur = () => screen.findByRole("slider", { name: "Moment de la game" }, { timeout: 8000 });

// jsdom n'a pas de WebGL : la carte à plat y prend toujours le relais, comme sur un appareil sans 3D.
beforeEach(() => {
  localStorage.clear();
  // Comme les navigateurs récents, qui renvoient une promesse.
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as never;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => void vi.unstubAllGlobals());

describe("Onglet Replay : le lecteur", () => {
  it("sans 3D, la carte à plat prend le relais, et rien ne démarre seul en animations réduites", async () => {
    await ouvrirLeLecteur();
    expect(screen.getByText(/Carte à plat/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Lecture" })).toBeVisible();
    expect(screen.getByText(/Trajets estimés/)).toBeVisible();
  }, 15_000);

  it("la frise mène au combat, sans annoncer son issue avant le dernier kill", async () => {
    await ouvrirLeLecteur();
    const combat = await screen.findByRole("button", { name: "Combat et héraut, 7:05" }, { timeout: 8000 });
    await userEvent.click(combat);
    expect(await curseur()).toHaveAttribute("aria-valuetext", "6:55");
    expect(screen.queryByText(/pour les (bleus|rouges)$/)).not.toBeInTheDocument();
    expect(combat).not.toHaveTextContent(/\d\/\d/);
    fireEvent.change(await curseur(), { target: { value: "480000" } });
    expect(combat).toHaveTextContent("2/1");
  }, 15_000);

  it("se conduit au clavier", async () => {
    await ouvrirLeLecteur();
    const barre = (await curseur()) as HTMLInputElement;
    const avant = Number(barre.value);
    barre.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(Number(barre.value)).toBe(avant + 10_000);
  }, 15_000);

  it("carte seule : tout s'efface, Échap ramène l'interface, et les choix sont gardés", async () => {
    await ouvrirLeLecteur();
    await curseur();
    await userEvent.click(screen.getByRole("button", { name: "Affichage" }));
    await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Frise des moments" }));
    expect(screen.queryByRole("list", { name: "Moments clés" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: "Carte seule" }));
    expect(await screen.findByRole("button", { name: "Quitter la carte seule" })).toBeVisible();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(await curseur()).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("shameless-affichage-du-replay")!)).toMatchObject({ frise: false, carteSeule: false });
  }, 15_000);

  it("s'arrête quand l'onglet du navigateur est caché", async () => {
    await ouvrirLeLecteur();
    await curseur();
    await userEvent.click(screen.getByRole("button", { name: "Lecture" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
    const cache = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.getByRole("button", { name: "Lecture" })).toBeVisible();
    cache.mockRestore();
  }, 15_000);
});

describe("Onglet Replay : les cas à part", () => {
  it("ne demande le replay qu'à l'ouverture de l'onglet", async () => {
    const api = mockApi({ "GET /auth/me": user(), "GET /games/42": game, "GET /games/42/replay": replayInvente });
    renderApp("/games/42");
    await screen.findByRole("tab", { name: "Replay" });
    expect(api.mock.calls.map(([requete]) => new URL(requete.url).pathname).filter((chemin) => chemin.endsWith("/replay"))).toEqual([]);
  });

  it("dit pourquoi une game n'a pas de replay", async () => {
    await ouvrir(problem(404));
    expect(await screen.findByRole("heading", { name: "Pas de replay pour cette game" })).toBeVisible();
    expect(screen.getByText(/saisie à la main/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
  });

  it("propose de réessayer après une erreur", async () => {
    await ouvrir(problem(500));
    expect(await screen.findByRole("button", { name: "Réessayer" })).toBeVisible();
  });

  it("dit qu'une timeline vide ne se rejoue pas", async () => {
    await ouvrir({ ...replayInvente, positions: [], mesures: [], evenements: [], dureeMs: 0 });
    expect(await screen.findByText(/aucune position/)).toBeVisible();
  });

  it("rejoue un remake sans kill ni objectif, avec un participant inconnu", async () => {
    await ouvrirLeLecteur({
      ...replayInvente,
      dureeMs: 90_000,
      joueurs: replayInvente.joueurs.map((j, i) => (i ? j : { ...j, playerId: null, prenom: "Joueur 1", championId: null })),
      positions: replayInvente.positions.filter((p) => p.t <= 60_000),
      mesures: [],
      evenements: [],
    });
    expect(await curseur()).toHaveAttribute("max", "90000");
  }, 15_000);
});

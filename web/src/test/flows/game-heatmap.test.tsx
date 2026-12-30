import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { mockApi, problem } from "@/test/api";
import { surLaCarte } from "@/lib/replay";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";
import { replayInvente } from "@/test/replay-invente";

const game: Schemas["GameRecapResponse"] = {
  id: 42, seriesId: null, gameNumber: 1, bestOf: 1, status: "completed", playedAt: "2026-10-16T20:30:00Z", completedAt: "2026-10-16T21:05:00Z",
  modifieeParAdminLe: null, teamASide: "blue", teamBSide: "red", winner: "B", teamAWins: 0, teamBWins: 1, seriesOutcome: "Gagnee", riotMatchId: "EUW1_1",
  match: null, teamAObjectifs: null, teamBObjectifs: null, chronologie: null, teamA: [], teamB: [],
};

async function ouvrir(replay: Parameters<typeof mockApi>[0][string]) {
  mockApi({ "GET /auth/me": user(), "GET /games/42": game, "GET /games/42/replay": replay });
  const vue = renderApp("/games/42");
  await userEvent.click(await screen.findByRole("tab", { name: "Heatmap" }));
  return vue;
}

describe("Onglet Heatmap", () => {
  it("montre les morts des bleus, puis suit les filtres", async () => {
    const { container } = await ouvrir(replayInvente);
    const points = () => container.querySelectorAll("[data-kill]").length;
    expect(await screen.findByRole("heading", { name: "Où meurent les bleus" }, { timeout: 8000 })).toBeVisible();
    expect(points()).toBe(2);
    await userEvent.click(screen.getByRole("button", { name: "Kills" }));
    expect(points()).toBe(4);
    await userEvent.click(screen.getByRole("button", { name: "Camille" }));
    expect(screen.getByRole("heading", { name: "Où tue Camille" })).toBeVisible();
    expect(points()).toBe(2);
    await userEvent.click(screen.getByRole("button", { name: "Rouges" }));
    expect(screen.getByRole("heading", { name: "Où tuent les rouges" })).toBeVisible();
    expect(points()).toBe(2);
  }, 15_000);

  it("montre la présence sans points, seulement en chaleur", async () => {
    const { container } = await ouvrir(replayInvente);
    await userEvent.click(await screen.findByRole("button", { name: "Présence" }, { timeout: 8000 }));
    expect(screen.getByRole("heading", { name: "Où sont les bleus" })).toBeVisible();
    expect(container.querySelectorAll("[data-kill]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-tache]")).toHaveLength(45);
  }, 15_000);

  it("raconte le kill visé, même à côté du point, et l'oublie quand un filtre l'écarte", async () => {
    const { container } = await ouvrir(replayInvente);
    const carte = await screen.findByRole("img", { name: /sur la carte/ }, { timeout: 8000 });
    carte.getBoundingClientRect = () => ({ left: 0, top: 0, width: 512, height: 512 }) as DOMRect;
    const [x, y] = surLaCarte(12300, 2300);
    fireEvent.pointerDown(carte, { clientX: x + 10, clientY: y - 10 });
    expect(screen.getByText("Ilan tue Driss")).toBeVisible();
    expect(screen.getByText("4:10, Bot")).toBeVisible();
    expect(container.querySelectorAll("[data-kill]")).toHaveLength(2);
    fireEvent.pointerDown(carte, { clientX: 5, clientY: 5 });
    expect(screen.queryByText("Ilan tue Driss")).not.toBeInTheDocument();
    fireEvent.pointerDown(carte, { clientX: x, clientY: y });
    await userEvent.click(screen.getByRole("button", { name: "Rouges" }));
    expect(screen.queryByText("Ilan tue Driss")).not.toBeInTheDocument();
  }, 15_000);

  it("isole une zone et liste ses kills, au clavier aussi", async () => {
    const { container } = await ouvrir(replayInvente);
    const zone = await screen.findByRole("button", { name: /^Bot/ }, { timeout: 8000 });
    await userEvent.click(zone);
    expect(zone).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelectorAll("[data-tache]")).toHaveLength(1);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: /4:10.*Ilan tue Driss/ })).toHaveFocus();
    expect(screen.getByText("4:10, Bot")).toBeVisible();
    await userEvent.click(zone);
    expect(container.querySelectorAll("[data-tache]")).toHaveLength(2);
  }, 15_000);

  it("colore les zones comme les points de la carte", async () => {
    const { container } = await ouvrir(replayInvente);
    await screen.findByRole("button", { name: /^Bot/ }, { timeout: 8000 });
    const largeur = (camp: string) => [...container.querySelectorAll(`[data-camp=${camp}]`)].reduce((somme, r) => somme + Number(r.getAttribute("width")), 0);
    expect(largeur("blue")).toBeGreaterThan(0);
    expect(largeur("red")).toBe(0);
    await userEvent.click(screen.getByRole("button", { name: "Les deux" }));
    expect(largeur("blue")).toBeGreaterThan(0);
    expect(largeur("red")).toBeGreaterThan(0);
  }, 15_000);

  it("compare deux joueurs sur la même carte, et un troisième remplace le deuxième", async () => {
    const { container } = await ouvrir(replayInvente);
    await userEvent.click(await screen.findByRole("button", { name: "Comparer" }, { timeout: 8000 }));
    expect(screen.getByText("Choisis deux joueurs.")).toBeVisible();
    const joueurs = within(screen.getByRole("group", { name: "Joueurs à comparer" }));
    await userEvent.click(joueurs.getByRole("button", { name: "Alix" }));
    expect(screen.getByText("Choisis un deuxième joueur.")).toBeVisible();
    await userEvent.click(joueurs.getByRole("button", { name: "Hana" }));
    expect(screen.getByRole("heading", { name: "Où meurent Alix et Hana" })).toBeVisible();
    expect(screen.getAllByRole("img", { name: /sur la carte/ })).toHaveLength(1);
    // Alix est mort une fois, Hana deux fois : un rond bleu, puis deux losanges rouges.
    const points = () => [...container.querySelectorAll("[data-kill] > *")].map((p) => [p.tagName, p.getAttribute("fill")]);
    expect(points()).toEqual([["circle", "var(--color-bleu)"], ["path", "var(--color-rouge)"], ["path", "var(--color-rouge)"]]);
    const mid = screen.getByRole("button", { name: /^Mid.*Alix :\s*0.*Hana :\s*2/ });
    await userEvent.click(mid);
    expect(mid).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelectorAll("[data-tache]")).toHaveLength(2);
    await userEvent.click(joueurs.getByRole("button", { name: "Driss" }));
    expect(screen.getByRole("heading", { name: "Où meurent Alix et Driss" })).toBeVisible();
    // Deux bleus : le second change de couleur et de forme, sinon on les confondrait.
    expect(points()).toEqual([["circle", "var(--color-bleu)"], ["path", "#8cf226"]]);
    await userEvent.click(screen.getByRole("button", { name: "Comparer" }));
    expect(screen.getByRole("heading", { name: "Où meurent les bleus" })).toBeVisible();
  }, 15_000);

  it("choisir un joueur deux fois revient à toute l'équipe", async () => {
    await ouvrir(replayInvente);
    const joueurs = within(await screen.findByRole("group", { name: "Joueur" }, { timeout: 8000 }));
    await userEvent.click(joueurs.getByRole("button", { name: "Alix" }));
    expect(screen.getByRole("heading", { name: "Où meurt Alix" })).toBeVisible();
    await userEvent.click(joueurs.getByRole("button", { name: "Alix" }));
    expect(joueurs.getByRole("button", { name: "Tous" })).toHaveAttribute("aria-pressed", "true");
  }, 15_000);

  it("sans replay, dit pourquoi", async () => {
    await ouvrir(problem(404, "Cette game n'a pas de replay."));
    expect(await screen.findByText("Pas de replay pour cette game")).toBeVisible();
  });
});

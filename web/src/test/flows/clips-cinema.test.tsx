import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { json, mockApi } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

type Clip = Schemas["ClipDeLaListe"];

const clip = (id: number, jour: string, auteurNom: string, overrides: Partial<Clip> = {}): Clip => ({
  id,
  gameId: null,
  rattachement: null,
  auteurNom,
  auteurDiscordId: "111111111111111111",
  publieLe: `${jour}T12:00:00Z`,
  nomFichier: `${id}.mp4`,
  contentType: "video/mp4",
  taille: 12_000_000,
  masqueDuFond: false,
  game: null,
  ...overrides,
});
const clips = [
  clip(5, "2026-12-20", "Elio"),
  clip(4, "2026-12-12", "Dana"),
  clip(3, "2026-12-12", "Chloé", { publieLe: "2026-12-12T11:00:00Z" }),
  clip(1, "2026-10-04", "Alice"),
];
/** Répond page par page, comme l'API. */
const parPages = (tous: Clip[], parPage = 200) => (request: Request) => {
  const page = Number(new URL(request.url).searchParams.get("page") ?? 1);
  return json({ items: tous.slice((page - 1) * parPage, page * parPage), total: tous.length, page, taille: parPage });
};
const enCours = () => screen.findByRole("region", { name: "Clip en cours" });
const source = () => document.querySelector("video[aria-label]")!.getAttribute("src");

describe("Clips, en plein écran", () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
  });

  it("s'ouvre sur la dernière soirée et enchaîne quand un clip se termine", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips) });
    renderApp("/clips?jour=2026-12-12");

    expect(await enCours()).toHaveTextContent("Chloé");
    expect(await enCours()).toHaveTextContent("clip 1 sur 2");
    fireEvent.ended(document.querySelector("video[aria-label]")!);
    expect(await enCours()).toHaveTextContent("Dana");
    fireEvent.ended(document.querySelector("video[aria-label]")!);
    await waitFor(async () => expect(await enCours()).toHaveTextContent("Elio"));
    expect(source()).toBe("/api/clips/5/fichier");
    expect(screen.queryByRole("button", { name: "Clip suivant" })).not.toBeInTheDocument();
  });

  it("mène à une date par le calendrier, en sautant les mois sans clip", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips) });
    const { router } = renderApp("/clips");

    expect(await enCours()).toHaveTextContent("Elio");
    await userEvent.click(screen.getByRole("button", { name: "Calendrier" }));
    const calendrier = screen.getByRole("dialog", { name: "Choisir une date" });
    await userEvent.click(within(calendrier).getByRole("button", { name: "Mois précédent" }));
    expect(calendrier).toHaveTextContent("Octobre 2026");
    await userEvent.click(within(calendrier).getByRole("button", { name: /4 octobre, 1 clip$/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ jour: "2026-10-04" }));
    expect(await enCours()).toHaveTextContent("Alice");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lit toutes les pages : un vieux jour s'ouvre par son adresse", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips, 2) });
    renderApp("/clips?jour=2026-10-04");

    await waitFor(async () => expect(await enCours()).toHaveTextContent("Alice"));
  });

  it("range un clip au jour de sa game, même publié après minuit", async () => {
    const game = { gameId: 42, seriesId: 5, gameNumber: 2, bestOf: 3, lanceeLe: "2026-12-12T12:00:00Z", scoreA: 1, scoreB: 0 };
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages([clip(9, "2026-12-13", "Zoé", { gameId: 42, game })]) });
    renderApp("/clips");

    expect(await enCours()).toHaveTextContent("samedi 12 décembre");
    expect(screen.getByRole("link", { name: "Ouvrir la game" })).toHaveAttribute("href", "/games/42");
  });

  it("mène à la gestion des clips, et dit quand il n'y en a aucun", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips) });
    const { unmount } = renderApp("/clips");
    expect(await screen.findByRole("link", { name: "Gérer" })).toHaveAttribute("href", "/clips?vue=soiree");
    unmount();

    mockApi({ "GET /auth/me": user(), "GET /clips": parPages([]) });
    renderApp("/clips");
    expect(await screen.findByText("Aucun clip pour l'instant")).toBeInTheDocument();
  });
});

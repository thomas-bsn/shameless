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

  it("s'ouvre sur un clip précis, même dans une page pas encore lue", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips, 1) });
    const { router } = renderApp("/clips?clip=4");

    expect(await enCours()).toHaveTextContent("Dana");
    fireEvent.ended(document.querySelector("video[aria-label]")!);
    await waitFor(async () => expect(await enCours()).toHaveTextContent("Elio"));
    expect(router.state.location.search).toEqual({ jour: "2026-12-20" });
  });

  it("met toute la salle en plein écran et y reste d'un clip à l'autre", async () => {
    let plein: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => plein });
    HTMLElement.prototype.requestFullscreen = function () {
      plein = document.querySelector(".scene");
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    };
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips) });
    renderApp("/clips?jour=2026-12-12");
    await enCours();

    await userEvent.click(screen.getByRole("button", { name: "Plein écran" }));
    expect(await screen.findByRole("button", { name: "Quitter le plein écran" })).toBeInTheDocument();
    const video = document.querySelector("video[aria-label]")!;
    expect(plein).toContainElement(video as HTMLElement);
    fireEvent.ended(video);
    expect(await enCours()).toHaveTextContent("Dana");
    expect(document.querySelector("video[aria-label]")).toBe(video);

    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
  });

  it("sur iPhone, ouvre le lecteur plein écran de l'appareil", async () => {
    const entrer = vi.fn();
    Object.assign(HTMLVideoElement.prototype, { webkitEnterFullscreen: entrer });
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips) });
    renderApp("/clips");
    await enCours();

    await userEvent.click(screen.getByRole("button", { name: "Plein écran" }));
    expect(entrer).toHaveBeenCalledOnce();
    Reflect.deleteProperty(HTMLVideoElement.prototype, "webkitEnterFullscreen");
  });

  it("ouvre une barre de volume, coupe le son à zéro et retient le volume choisi", async () => {
    localStorage.clear();
    mockApi({ "GET /auth/me": user(), "GET /clips": parPages(clips) });
    const { unmount } = renderApp("/clips");
    await enCours();
    const video = () => document.querySelector<HTMLVideoElement>("video[aria-label]")!;
    expect(video().muted).toBe(true);
    expect(screen.queryByRole("slider", { name: "Volume" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Activer le son" }));
    expect(video().muted).toBe(false);
    fireEvent.change(screen.getByRole("slider", { name: "Volume" }), { target: { value: "0.4" } });
    expect(video().volume).toBe(0.4);
    fireEvent.change(screen.getByRole("slider", { name: "Volume" }), { target: { value: "0" } });
    expect(video().muted).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Activer le son" }));
    expect(screen.getByRole("slider", { name: "Volume" })).toHaveValue("0.4");
    await userEvent.click(screen.getByRole("button", { name: "Régler le volume" }));
    expect(screen.queryByRole("slider", { name: "Volume" })).not.toBeInTheDocument();
    unmount();

    renderApp("/clips");
    await enCours();
    expect(video().volume).toBe(0.4);
    localStorage.clear();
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

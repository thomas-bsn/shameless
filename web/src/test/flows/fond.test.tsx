import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockApi, problem } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const page = { "GET /soirees/open": { soiree: null } };

const clips = [
  { id: 11, auteurNom: "Mina", gameId: 14 },
  { id: 12, auteurNom: "Elio", gameId: null },
  { id: 13, auteurNom: "Tao", gameId: 3 },
];

/** jsdom n'a pas matchMedia : on simule l'écran étroit et la réduction des animations. */
function stubEcran({ etroit = false, reduit = false } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") ? reduit : query.includes("max-width") ? etroit : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const video = () => document.querySelector("video");
const decor = () => screen.queryByTestId("fond-fixe");

beforeEach(() => stubEcran());

describe("Fond", () => {
  it("plays the first clip muted, credits its author and Game, and loads a single video", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");

    await screen.findByText("Mina");
    expect(video()).toHaveAttribute("src", "/api/clips/11/fichier");
    expect(video()?.muted).toBe(true);
    expect(document.querySelectorAll("video")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Game 14" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Regarder" })).toHaveAttribute("href", "/clips?clip=11");
  });

  it("moves to the next clip with « Suivant »", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");

    await userEvent.click(await screen.findByRole("button", { name: "Suivant" }));

    expect(video()).toHaveAttribute("src", "/api/clips/12/fichier");
    expect(screen.getByText("Elio")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Game/ })).not.toBeInTheDocument();
  });

  it("chains the next clip when one ends, and loops back after the last", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips.slice(0, 2), ...page });
    renderApp("/soiree");
    await screen.findByText("Mina");

    fireEvent.ended(video()!);
    await screen.findByText("Elio");
    fireEvent.ended(video()!);
    await screen.findByText("Mina");
  });

  it("skips an unreadable clip without showing an error", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");
    await screen.findByText("Mina");

    fireEvent.error(video()!);

    await screen.findByText("Elio");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("falls back to the fixed backdrop when every clip fails", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips.slice(0, 2), ...page });
    renderApp("/soiree");
    await screen.findByText("Mina");

    fireEvent.error(video()!);
    await screen.findByText("Elio");
    fireEvent.error(video()!);

    await waitFor(() => expect(video()).toBeNull());
    expect(decor()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suivant" })).not.toBeInTheDocument();
  });

  it("shows the fixed backdrop when the Instance has no clip", async () => {
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": [], ...page });
    renderApp("/soiree");

    expect(await screen.findByTestId("fond-fixe")).toBeInTheDocument();
    expect(video()).toBeNull();
    expect(screen.queryByRole("button", { name: "Suivant" })).not.toBeInTheDocument();
  });

  it("shows the fixed backdrop on a narrow screen, without fetching clips", async () => {
    stubEcran({ etroit: true });
    const fetchMock = mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");

    expect(await screen.findByTestId("fond-fixe")).toBeInTheDocument();
    expect(video()).toBeNull();
    expect(fetchMock.mock.calls.some(([req]) => new URL(req.url).pathname === "/api/clips/fond")).toBe(false);
  });

  it("shows the fixed backdrop when the user asks for reduced motion", async () => {
    stubEcran({ reduit: true });
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");

    expect(await screen.findByTestId("fond-fixe")).toBeInTheDocument();
    expect(video()).toBeNull();
  });

  it("preloads only the metadata of the next clip, off screen", async () => {
    const creees: HTMLVideoElement[] = [];
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((tag: string, options?: ElementCreationOptions) => {
      const element = createElement(tag, options);
      if (tag === "video") creees.push(element as HTMLVideoElement);
      return element;
    }) as typeof document.createElement);
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");
    await screen.findByText("Mina");

    const suivant = creees.find((v) => v.getAttribute("src") === "/api/clips/12/fichier");
    expect(suivant?.preload).toBe("metadata");
    expect(document.querySelectorAll("video")).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("does not call play() on visibility changes while the Fond is inactive", async () => {
    stubEcran({ reduit: true });
    const play = vi.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.play = play;
    mockApi({ "GET /auth/me": user(), "GET /clips/fond": clips, ...page });
    renderApp("/soiree");
    await screen.findByTestId("fond-fixe");

    document.dispatchEvent(new Event("visibilitychange"));

    expect(play).not.toHaveBeenCalled();
  });

  it("does not request clips on pages without a session", async () => {
    const fetchMock = mockApi({ "GET /auth/me": problem(401), "GET /clips/fond": clips });
    renderApp("/connexion");

    expect(await screen.findByRole("link", { name: /Se connecter/ })).toBeInTheDocument();
    expect(video()).toBeNull();
    expect(fetchMock.mock.calls.some(([req]) => new URL(req.url).pathname === "/api/clips/fond")).toBe(false);
  });

  it("montre des illustrations au hasard quand le réglage coupe les clips", async () => {
    vi.stubGlobal("Image", class { src = ""; decode = () => Promise.resolve(); addEventListener() {} removeEventListener() {} });
    const api = mockApi({
      "GET /auth/me": user(),
      "GET /instance": { sitePublic: true, fondEnClips: false },
      "GET /clips/fond": clips,
      "GET /champions": [{ id: "Zed", key: "238", name: "Zed", imageUrl: "https://ddragon.leagueoflegends.com/cdn/15.1.1/img/champion/Zed.png", voies: ["Mid"] }],
      ...page,
    });
    // Data Dragon est lu par `fetch(adresse)`, pas par le client de l'API.
    vi.stubGlobal("fetch", (entree: Request | string) =>
      typeof entree === "string" ? Promise.resolve(Response.json({ data: { Zed: { skins: [{ num: 3, name: "Zed néon" }] } } })) : api(entree),
    );
    renderApp("/");

    expect((await screen.findByTestId("illustration")).getAttribute("src")).toContain("Zed_3.jpg");
    expect(video()).toBeNull();
    expect(api.mock.calls.some(([req]) => new URL(req.url).pathname === "/api/clips/fond")).toBe(false);
  });
});

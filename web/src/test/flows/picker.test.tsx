import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { json, mockApi, problem } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

type Picker = Schemas["PickerResponse"];
type Participant = Schemas["GameParticipantDto"];

const participant = (playerId: number, cost: number, overrides: Partial<Participant> = {}): Participant => ({
  playerId,
  prenom: `Joueur${playerId}`,
  riotId: `J${playerId}#EUW`,
  avatarUrl: null,
  isPlacement: false,
  rankTier: null,
  rankDivision: null,
  cost,
  role: null,
  ...overrides,
});

const dix = Array.from({ length: 10 }, (_, i) => participant(i + 1, 3));

const picker = (overrides: Partial<Picker> = {}): Picker => ({
  players: dix,
  methode: null,
  variante: null,
  teamA: [],
  teamB: [],
  teamACost: 0,
  teamBCost: 0,
  ecartCost: 0,
  canValidate: false,
  capitaineA: null,
  capitaineB: null,
  premierPick: null,
  picks: [],
  equipeAuTrait: null,
  ...overrides,
});

const tirage = (): Picker =>
  picker({
    methode: "Roulette",
    variante: "Equilibree",
    teamA: dix.slice(0, 5).map((p, i) => ({ ...p, cost: 5 - i * 0.5 })),
    teamB: dix.slice(5).map((p, i) => ({ ...p, cost: 4.8 - i * 0.5 })),
    teamACost: 17.3,
    teamBCost: 17.7,
    ecartCost: 0.4,
    canValidate: true,
  });

const soireeAvec = (p: Picker | null): Schemas["OpenSoireeResponse"] => ({
  soiree: { id: 7, status: "Open", openedAt: "2026-10-16T19:00:00Z", closedAt: null, picker: p },
});

const joueurs = Array.from({ length: 10 }, (_, i) =>
  player({ id: i + 1, prenom: `Joueur${i + 1}`, riotId: `J${i + 1}#EUW` }),
);

const etapes = () => within(screen.getByRole("list", { name: "Où en est la soirée" }));

// jsdom n'a pas ResizeObserver, dont les cases à cocher de Radix ont besoin dans un formulaire.
beforeEach(() => {
  // Ni ces API, que le menu déroulant de Radix appelle.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

function stubMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  }));
}

describe("Picker : choix des dix joueurs", () => {
  it("montre où en est la soirée et met en avant les joueurs", async () => {
    mockApi({ "GET /auth/me": user(), "GET /soirees/open": soireeAvec(null), "GET /players": joueurs });
    renderApp("/soiree/picker");

    await screen.findByRole("checkbox", { name: /Joueur1\b/ });
    const noms = etapes()
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(noms).toEqual(["Joueurs", "Équipes", "Capitaines", "Draft", "En jeu", "Résultat"]);
    expect(etapes().getByText("Joueurs").closest("li")).toHaveAttribute("aria-current", "step");
  });

  it("compte les joueurs et indique combien il en reste avant de former les équipes", async () => {
    mockApi({ "GET /auth/me": user(), "GET /soirees/open": soireeAvec(null), "GET /players": joueurs });
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("checkbox", { name: /Joueur1\b/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Joueur2\b/ }));

    expect(screen.getByText("2/10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Encore 8 joueurs" })).toBeDisabled();
  });

  it("affiche un bandeau avec Réessayer quand les joueurs ne se chargent pas", async () => {
    let appels = 0;
    mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": soireeAvec(null),
      "GET /players": () => (++appels === 1 ? problem(500, "Les joueurs sont injoignables.") : json(joueurs)),
    });
    renderApp("/soiree/picker");

    expect(await screen.findByText("Les joueurs sont injoignables.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(await screen.findByRole("checkbox", { name: /Joueur1\b/ })).toBeInTheDocument();
  });
});

describe("Picker : Roulette", () => {
  function mockRoulette() {
    let courant: Picker | null = picker({ methode: null });
    return mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": () => json(soireeAvec(courant)),
      "GET /players": joueurs,
      "POST /soirees/open/picker/roulette": () => {
        courant = tirage();
        return json(courant);
      },
    });
  }

  it("déroule le tirage sur la page puis affiche le résultat avec l'écart", async () => {
    stubMotion(false);
    mockRoulette();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Équilibrée" }));
    const tirageEnCours = await screen.findByRole("region", { name: "Tirage en cours" });
    await userEvent.click(within(tirageEnCours).getByRole("button", { name: "Passer l'animation" }));

    expect(screen.queryByRole("region", { name: "Tirage en cours" })).not.toBeInTheDocument();
    expect(await screen.findByText("Voilà les équipes")).toBeInTheDocument();
    expect(screen.getByText("Équilibré, 0,40 d'écart")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Équipe A" })).getByText("17,30 pts")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Équipe B" })).getByText("17,70 pts")).toBeInTheDocument();
    expect(etapes().getByText("Équipes").closest("li")).toHaveAttribute("aria-current", "step");
  });

  it("saute le mouvement du tirage quand l'utilisateur réduit les animations", async () => {
    stubMotion(true);
    mockRoulette();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Équilibrée" }));

    expect(await screen.findByText("Voilà les équipes")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Tirage en cours" })).not.toBeInTheDocument();
  });

  it("permet de relancer le tirage", async () => {
    stubMotion(true);
    const fetchMock = mockRoulette();
    renderApp("/soiree/picker");
    await userEvent.click(await screen.findByRole("button", { name: "Équilibrée" }));

    await userEvent.click(await screen.findByRole("button", { name: "Relancer" }));

    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([r]) => r.method === "POST" && r.url.endsWith("/picker/roulette")),
      ).toHaveLength(2),
    );
  });
});

/** Après une Roulette, la couronne va au plus gros cost de chaque Équipe ; un clic la donne à un autre. */
const couronner = async (prenom: string, equipe: "A" | "B") =>
  userEvent.click(await screen.findByRole("button", { name: `${prenom} capitaine de l'équipe ${equipe}` }));

describe("Picker : Capitaines après une Roulette", () => {
  function mockRoulette(surSide?: (side: unknown) => void) {
    let creation: Record<string, unknown> | null = null;
    mockApi({
      "PUT /series/5/side": async (req) => {
        surSide?.(await req.json());
        return json({});
      },
      "GET /auth/me": user(),
      "GET /soirees/open": soireeAvec(tirage()),
      "GET /players": joueurs,
      "POST /soirees/open/picker/validate": async (req) => {
        creation = await req.json();
        return json({ seriesId: 5 });
      },
    });
    return () => creation;
  }

  it("couronne d'office le plus gros cost de chaque Équipe, et propose les autres", async () => {
    stubMotion(true);
    const creation = mockRoulette();
    renderApp("/soiree/picker");

    const equipeA = await screen.findByRole("group", { name: "Équipe A" });
    expect(within(equipeA).getAllByLabelText("Capitaine")).toHaveLength(1);
    expect(within(equipeA).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(
      ["Joueur2", "Joueur3", "Joueur4", "Joueur5"].map((j) => `${j} capitaine de l'équipe A`),
    );

    await userEvent.click(screen.getByRole("button", { name: "Créer la série" }));
    await vi.waitFor(() => expect(creation()).toMatchObject({ capitaineA: 1, capitaineB: 6 }));
  });

  it("fixe le side de la game 1 choisi à la création : pile ou face par défaut, ou Équipe A blue / red", async () => {
    stubMotion(true);
    const sides: unknown[] = [];
    mockRoulette((side) => sides.push(side));
    renderApp("/soiree/picker");

    const choix = await screen.findByRole("group", { name: "Side de la game 1" });
    expect(within(choix).getByRole("radio", { name: "Pile ou face" })).toBeChecked();
    await userEvent.click(within(choix).getByRole("radio", { name: "A red" }));
    await userEvent.click(screen.getByRole("button", { name: "Créer la série" }));

    await vi.waitFor(() => expect(sides).toEqual([{ side: "red" }]));
  });

  it("envoie les deux Capitaines choisis à la création de la série", async () => {
    stubMotion(true);
    const creation = mockRoulette();
    renderApp("/soiree/picker");
    await couronner("Joueur2", "A");
    await couronner("Joueur7", "B");

    await userEvent.click(screen.getByRole("button", { name: "Créer la série" }));

    await vi.waitFor(() => expect(creation()).toMatchObject({ capitaineA: 2, capitaineB: 7 }));
  });
});

describe("Picker : modifier les équipes d'une Roulette", () => {
  function mockModifiable(depart: Picker = tirage()) {
    let courant = depart;
    let creation: unknown = null;
    const demandes: unknown[] = [];
    mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": () => json(soireeAvec(courant)),
      "GET /players": [...joueurs, player({ id: 11, prenom: "Zoé", riotId: "Zoé#EUW" })],
      "POST /soirees/open/picker/roulette/remplacement": async (req) => {
        const { sortantId, entrantId } = (await req.json()) as { sortantId: number; entrantId: number };
        demandes.push({ sortantId, entrantId });
        const tous = [...courant.teamA, ...courant.teamB, participant(11, 1, { prenom: "Zoé" })];
        const de = (id: number) => tous.find((p) => p.playerId === id)!;
        const change = (p: Participant) => (p.playerId === sortantId ? de(entrantId) : p.playerId === entrantId ? de(sortantId) : p);
        courant = { ...courant, players: courant.players.map(change), teamA: courant.teamA.map(change), teamB: courant.teamB.map(change) };
        return json(courant);
      },
      "POST /soirees/open/picker/validate": async (req) => {
        creation = await req.json();
        return json({ seriesId: 5 });
      },
    });
    return { demandes, creation: () => creation };
  }
  const equipe = (nom: "A" | "B") => within(screen.getByRole("group", { name: `Équipe ${nom}` }));

  it("échange deux joueurs, garde le format choisi, et le capitaine parti rend la couronne", async () => {
    stubMotion(true);
    const { demandes, creation } = mockModifiable();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("radio", { name: "BO5" }));
    await userEvent.click(screen.getByRole("button", { name: "Modifier les équipes" }));
    await userEvent.click(screen.getByRole("button", { name: "Changer Joueur1" }));
    await userEvent.click(screen.getByRole("button", { name: "Échanger Joueur1 avec Joueur8" }));

    expect(await equipe("A").findByText("Joueur8")).toBeInTheDocument();
    expect(equipe("B").getByText("Joueur1")).toBeInTheDocument();
    expect(demandes).toEqual([{ sortantId: 1, entrantId: 8 }]);

    await userEvent.click(screen.getByRole("button", { name: "Créer la série" }));
    await vi.waitFor(() => expect(creation()).toMatchObject({ format: 5, capitaineA: 2, capitaineB: 1 }));
  });

  it("remplace un joueur par un autre, cherché parmi ceux qui ne jouent pas", async () => {
    stubMotion(true);
    const { demandes } = mockModifiable();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Modifier les équipes" }));
    await userEvent.click(screen.getByRole("button", { name: "Changer Joueur7" }));
    const choix = within(await screen.findByRole("list", { name: "Remplaçants" }));
    expect(choix.getAllByRole("button")).toHaveLength(1);
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher un remplaçant" }), "zoe");
    await userEvent.click(choix.getByRole("button", { name: "Remplacer Joueur7 par Zoé" }));

    expect(await equipe("B").findByText("Zoé")).toBeInTheDocument();
    expect(equipe("B").queryByText("Joueur7")).not.toBeInTheDocument();
    expect(demandes).toEqual([{ sortantId: 7, entrantId: 11 }]);
  });

  it("n'est pas proposé après une Draft", async () => {
    stubMotion(true);
    mockModifiable({ ...tirage(), methode: "Draft", variante: null, capitaineA: 1, capitaineB: 6 });
    renderApp("/soiree/picker");

    await screen.findByText("Voilà les équipes");
    expect(screen.queryByRole("button", { name: "Modifier les équipes" })).not.toBeInTheDocument();
  });
});

describe("Picker : Autorole puis Série", () => {
  function mockEquipes() {
    let creation: unknown = null;
    const fetchMock = mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": soireeAvec(tirage()),
      "GET /players": joueurs,
      "POST /soirees/open/picker/validate": async (req) => {
        creation = await req.json();
        return json({ seriesId: 5 });
      },
      "POST /soirees/open/picker/autorole": json(tirage()),
    });
    return { fetchMock, creation: () => creation };
  }

  it("tire les rôles, sans quitter les équipes", async () => {
    stubMotion(true);
    const { fetchMock } = mockEquipes();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Au hasard" }));

    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([r]) => r.url.endsWith("/picker/autorole"))).toBe(true));
    expect(await screen.findByRole("button", { name: "Créer la série" })).toBeEnabled();
  });

  it("revient aux rôles choisis en jeu après un tirage", async () => {
    stubMotion(true);
    let etat = { ...tirage(), teamA: tirage().teamA.map((p) => ({ ...p, role: "Top" as const })) };
    mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": () => json(soireeAvec(etat)),
      "GET /players": joueurs,
      "DELETE /soirees/open/picker/autorole": () => json((etat = tirage() as typeof etat)),
    });
    renderApp("/soiree/picker");

    expect(await screen.findByRole("button", { name: "Au hasard" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Choisis en draft" }));

    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Relancer les rôles" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Choisis en draft" })).toHaveAttribute("aria-pressed", "true");
  });

  it("crée la série avec le format et Fearless choisis", async () => {
    stubMotion(true);
    const { creation } = mockEquipes();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("radio", { name: "BO5" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Fearless" }));
    await userEvent.click(screen.getByRole("button", { name: "Créer la série" }));

    await vi.waitFor(() => expect(creation()).toMatchObject({ format: 5, fearless: true, modeDeDraft: "Tournament" }));
  });

  it("crée la série en Blind pick, sans draft de champions sur le site", async () => {
    stubMotion(true);
    const { creation } = mockEquipes();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("radio", { name: "Blind pick" }));
    await userEvent.click(screen.getByRole("button", { name: "Créer la série" }));

    await vi.waitFor(() => expect(creation()).toMatchObject({ modeDeDraft: "BlindPick" }));
  });

  it("mène à l'Écran de préparation de la série créée", async () => {
    stubMotion(true);
    mockEquipes();
    const { router } = renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Créer la série" }));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/series/5/preparation"));
  });
});

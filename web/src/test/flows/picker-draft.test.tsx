import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { json, mockApi } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

type Picker = Schemas["PickerResponse"];
type Participant = Schemas["GameParticipantDto"];

const participant = (playerId: number, cost: number): Participant => ({
  playerId,
  prenom: `Joueur${playerId}`,
  riotId: `J${playerId}#EUW`,
  avatarUrl: null,
  rankTier: null,
  rankDivision: null,
  cost,
  role: null,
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

const joueurs = Array.from({ length: 10 }, (_, i) =>
  player({ id: i + 1, prenom: `Joueur${i + 1}`, riotId: `J${i + 1}#EUW` }),
);

const somme = (equipe: Participant[]) => equipe.reduce((s, p) => s + (p.cost ?? 0), 0);

/** La Draft après le désignation des capitaines (Joueur1 cost 5 en A, Joueur2 cost 4 en B), A au trait. */
const apresCapitaines = (): Picker =>
  picker({
    methode: "Draft",
    teamA: [{ ...dix[0]!, cost: 5 }],
    teamB: [{ ...dix[1]!, cost: 4 }],
    teamACost: 5,
    teamBCost: 4,
    capitaineA: 1,
    capitaineB: 2,
    premierPick: "A",
    equipeAuTrait: "A",
  });

const draftTerminee = (): Picker => {
  const teamA = [{ ...dix[0]!, cost: 5 }, ...dix.slice(2, 6)];
  const teamB = [{ ...dix[1]!, cost: 4 }, ...dix.slice(6)];
  return picker({
    methode: "Draft",
    teamA,
    teamB,
    teamACost: somme(teamA),
    teamBCost: somme(teamB),
    capitaineA: 1,
    capitaineB: 2,
    premierPick: "A",
    canValidate: true,
  });
};

// jsdom n'a pas ResizeObserver, dont les cases à cocher de Radix ont besoin dans un formulaire.
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

function mockDraft(apresPick: () => Picker = apresCapitaines) {
  let courant: Picker = picker();
  let lancement: unknown = null;
  let pick: unknown = null;
  mockApi({
    "GET /auth/me": user(),
    "GET /soirees/open": () =>
      json({ soiree: { id: 7, status: "Open", openedAt: "2026-10-16T19:00:00Z", closedAt: null, picker: courant } }),
    "GET /players": joueurs,
    "POST /soirees/open/picker/draft": async (req) => {
      lancement = await req.json();
      courant = apresCapitaines();
      return json(courant);
    },
    "POST /soirees/open/picker/draft/picks": async (req) => {
      pick = await req.json();
      courant = apresPick();
      return json(courant);
    },
  });
  return { lancement: () => lancement, pick: () => pick };
}

/** Lance la draft et passe le pile ou face ; rend la liste des joueurs à choisir. */
async function jusquAuxChoix() {
  await userEvent.click(await screen.findByRole("button", { name: "Lancer la draft" }));
  await userEvent.click(await screen.findByRole("button", { name: "Commencer la draft" }));
  return screen.findByRole("list", { name: "Joueurs à choisir" });
}

describe("Picker : Draft", () => {
  it("désigne le premier à choisir par pile ou face", async () => {
    // Animations réduites : la pièce est déjà retombée.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    const { lancement } = mockDraft();
    renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Lancer la draft" }));
    const pile = await screen.findByRole("region", { name: "Pile ou face" });

    expect(lancement()).toMatchObject({ capitaines: "PlusGrosCosts", premierPick: null });
    expect(within(pile).getByText("Joueur1")).toBeInTheDocument();
    expect(within(pile).getByText("Joueur2")).toBeInTheDocument();
    expect(within(pile).getByRole("status").parentElement).toHaveTextContent("Joueur1Choisit en premier");
  });

  it("dit qui choisit, montre le cost des deux équipes et les joueurs encore libres", async () => {
    mockDraft();
    renderApp("/soiree/picker");

    const libres = await jusquAuxChoix();

    expect(screen.getByRole("heading", { level: 1, name: "Joueur1 choisit" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Équipe A" })).getByText("5 pts")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Équipe B" })).getByText("4 pts")).toBeInTheDocument();
    expect(within(libres).getAllByRole("button")).toHaveLength(8);
    expect(within(libres).queryByRole("button", { name: "Choisir Joueur1" })).not.toBeInTheDocument();
  });

  it("place le joueur choisi puis montre les équipes à dix joueurs", async () => {
    const { pick } = mockDraft(draftTerminee);
    renderApp("/soiree/picker");
    const libres = await jusquAuxChoix();

    await userEvent.click(within(libres).getByRole("button", { name: "Choisir Joueur5" }));

    await vi.waitFor(() => expect(pick()).toEqual({ equipe: "A", playerId: 5 }));
    expect(await screen.findByText("Voilà les équipes")).toBeInTheDocument();
  });

  it("laisse revenir au choix de la méthode, puis reprendre la draft en cours", async () => {
    mockDraft();
    renderApp("/soiree/picker");
    await jusquAuxChoix();

    await userEvent.click(screen.getByRole("button", { name: "Retour au choix roulette ou draft" }));
    await userEvent.click(await screen.findByRole("button", { name: "Garder les équipes actuelles" }));

    expect(await screen.findByRole("list", { name: "Joueurs à choisir" })).toBeInTheDocument();
  });
});

describe("Picker : capitaines distincts", () => {
  // jsdom n'implémente pas ces API, que le menu déroulant de Radix appelle.
  beforeEach(() => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
  });

  async function ouvrirLaListe(nom: string) {
    await userEvent.click(await screen.findByRole("combobox", { name: nom }));
    return screen.findAllByRole("option");
  }

  it("grise en B le joueur choisi capitaine en A, et inversement", async () => {
    mockDraft();
    renderApp("/soiree/picker");
    await userEvent.click(await screen.findByRole("button", { name: "À la main" }));

    await ouvrirLaListe("Capitaine A");
    await userEvent.click(screen.getByRole("option", { name: "Joueur3" }));

    await ouvrirLaListe("Capitaine B");
    expect(screen.getByRole("option", { name: "Joueur3" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "Joueur4" })).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("option", { name: "Joueur4" }));

    await ouvrirLaListe("Capitaine A");
    expect(screen.getByRole("option", { name: "Joueur4" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "Joueur3" })).not.toHaveAttribute("aria-disabled", "true");
  });
});

describe("Picker : équipes issues d'une Draft", () => {
  it("garde les capitaines de la Draft, sans proposer d'en changer", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": {
        soiree: { id: 7, status: "Open", openedAt: "2026-10-16T19:00:00Z", closedAt: null, picker: draftTerminee() },
      },
      "GET /players": joueurs,
    });
    renderApp("/soiree/picker");

    const equipeA = await screen.findByRole("group", { name: "Équipe A" });
    expect(within(equipeA).getAllByLabelText("Capitaine")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /capitaine de l'équipe/ })).not.toBeInTheDocument();
  });
});

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { json, mockApi, problem } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const visiteur = { "GET /auth/me": problem(401), "GET /instance": { sitePublic: true, fondEnClips: true } };

describe("Site public (ADR 0027)", () => {
  it("laisse un visiteur lire le site, avec le menu et un bouton pour se connecter", async () => {
    mockApi({ ...visiteur, "GET /soirees/open": { soiree: null } });

    const { router } = renderApp("/");

    expect(await screen.findByRole("heading", { name: /On joue/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/soiree");
    expect(within(screen.getByRole("navigation", { name: "Navigation principale" })).getByRole("link", { name: "Joueurs" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ouvrir une soirée" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Se connecter avec Discord" })).toBeInTheDocument();
  });

  it("montre les joueurs, mais demande une connexion pour en ajouter un", async () => {
    mockApi({ ...visiteur, "GET /players": [player({ id: 1, prenom: "Alice" })] });
    const { router } = renderApp("/joueurs?vue=soloq");

    expect(await screen.findByRole("link", { name: /Alice/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Ajouter un joueur" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/connexion"));
    expect(router.state.location.search).toEqual({ redirect: "/joueurs" });
  });

  it.each(["/compte", "/administration", "/soiree/picker", "/series/3/organisateur", "/series/3/preparation", "/clips?vue=soiree"])(
    "demande une connexion pour %s",
    async (page) => {
      mockApi(visiteur);
      const { router } = renderApp(page);
      expect(await screen.findByRole("link", { name: "Se connecter avec Discord" })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/connexion");
    },
  );

  it("renvoie à la connexion si le site passe en privé pendant la visite", async () => {
    let ouvert = true;
    mockApi({
      ...visiteur,
      "GET /instance": () => json({ sitePublic: ouvert, fondEnClips: true }),
      "GET /soirees/open": { soiree: null },
      "GET /players": () => (ouvert ? json([]) : problem(401)),
    });
    const { router } = renderApp("/");
    await screen.findByRole("heading", { name: /On joue/ });

    ouvert = false;
    await userEvent.click(screen.getByRole("link", { name: "Joueurs" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/connexion"));
  });
});

describe("Nouveau joueur pendant le choix des dix", () => {
  it("l'ajoute et le coche, sans quitter la sélection", async () => {
    let joueurs = [player({ id: 1, prenom: "Alice" })];
    mockApi({
      "GET /auth/me": user(),
      "GET /soirees/open": { soiree: { id: 7, status: "Open", openedAt: "2026-10-16T19:00:00Z", closedAt: null, picker: null } },
      "GET /players": () => json(joueurs),
      "GET /players/riot-preview": { riotId: "Bob#EUW", rankTier: "GOLD", rankDivision: 2, lp: 10, mainRole: "TOP", alreadyRegistered: false },
      "POST /players": () => {
        joueurs = [...joueurs, player({ id: 2, prenom: "Bob" })];
        return json({ id: 2, prenom: "Bob", riotId: "Bob#EUW", rankTier: "GOLD", rankDivision: 2, lp: 10 });
      },
    });
    const { router } = renderApp("/soiree/picker");

    await userEvent.click(await screen.findByRole("button", { name: "Nouveau joueur" }));
    await userEvent.type(screen.getByLabelText("Prénom"), "Bob");
    await userEvent.type(screen.getByLabelText("RiotId"), "Bob#EUW");
    await userEvent.click(screen.getByRole("button", { name: "Vérifier le compte" }));
    await userEvent.click(await screen.findByRole("button", { name: "Ajouter Bob" }));

    expect(await screen.findByRole("checkbox", { name: /Bob/ })).toBeChecked();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1/10");
    expect(router.state.location.pathname).toBe("/soiree/picker");
  });
});

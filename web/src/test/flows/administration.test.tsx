import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { json, mockApi, problem } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const admin = () => user({ isAdmin: true });

const pendingGame = (overrides: Partial<Schemas["PendingGameResponse"]> = {}): Schemas["PendingGameResponse"] => ({
  id: 12,
  playedAt: "2026-10-16T19:28:00Z",
  seriesId: 5,
  status: "pending",
  participants: [],
  ...overrides,
});

const series = (overrides: Partial<Schemas["SeriesResponse"]> = {}): Schemas["SeriesResponse"] => ({
  seriesId: 5,
  soireeId: 1,
  format: 3,
  fearless: false,
  outcome: "EnCours",
  winningTeam: null,
  teamAWins: 1,
  teamBWins: 0,
  teamA: [],
  teamB: [],
  capitaineA: null,
  capitaineB: null,
  games: [],
  ...overrides,
});

const cost = (overrides: Partial<Schemas["PlayerCostResponse"]> = {}): Schemas["PlayerCostResponse"] => ({
  playerId: 1,
  name: "Alice",
  mois: "2026-10-01",
  cost: 3,
  tier: "C",
  costDeDepart: 3,
  sourceDuCostDeDepart: "RangSoloQ",
  gamesTerminees: 0,
  victoires: 0,
  winrate: null,
  gamesNotees: 0,
  noteMoyenne: null,
  evolue: false,
  gamesMinimum: 5,
  ajustementPerformance: 0,
  ajustementResultats: 0,
  ...overrides,
});

const calme = {
  "GET /games/pending": [],
  "GET /series/active": { series: [] },
  "GET /players": [],
};

describe("Administration", () => {
  it("refuse clairement un utilisateur qui n'est pas Administrateur, sans appeler les actions", async () => {
    const api = mockApi({ "GET /auth/me": user({ isAdmin: false }), ...calme });
    renderApp("/administration");

    expect(await screen.findByText(/réservée aux administrateurs/i)).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Joueurs" })).not.toBeInTheDocument();
    expect(api.mock.calls.some(([req]) => (req as Request).url.includes("/games/pending"))).toBe(false);
  });

  it("dit que tout est en ordre quand il n'y a rien à traiter", async () => {
    mockApi({ "GET /auth/me": admin(), ...calme });
    renderApp("/administration");

    expect(await screen.findByText(/aucun rapport n'attend/i)).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("compte sur le lien Admin les games à régler, sans celles de la série en cours", async () => {
    mockApi({
      "GET /auth/me": admin(),
      ...calme,
      "GET /games/pending": [pendingGame({ id: 12, seriesId: 4 }), pendingGame({ id: 13, seriesId: 5 })],
      "GET /series/active": { series: [series()] },
    });
    renderApp("/administration?onglet=administrateurs");

    await waitFor(() => expect(screen.getByRole("link", { name: /^Admin/ })).toHaveTextContent("1"));
  });

  it("liste les games sans résultat et saisit le gagnant, puis le bandeau disparaît", async () => {
    let pending = [pendingGame()];
    const api = mockApi({
      "GET /auth/me": admin(),
      ...calme,
      "GET /games/pending": () => json(pending),
      "PUT /games/12/result": async (request) => {
        expect(await request.json()).toEqual({ winner: "B" });
        pending = [];
        return json({ gameId: 12, winner: "B", teamASide: "blue" });
      },
    });
    renderApp("/administration");

    const bandeau = await screen.findByRole("region", { name: "À traiter" });
    expect(within(bandeau).getByText(/Game 12/)).toBeInTheDocument();
    await userEvent.click(within(bandeau).getByRole("button", { name: "Victoire Équipe B" }));

    expect(await screen.findByText("Aucune série en cours.")).toBeInTheDocument();
    expect(api.mock.calls.some(([req]) => (req as Request).method === "PUT")).toBe(true);
  });

  it("interrompt une série après une confirmation qui rappelle que les games jouées restent", async () => {
    let actives = [series()];
    const api = mockApi({
      "GET /auth/me": admin(),
      ...calme,
      "GET /series/active": () => json({ series: actives }),
      "POST /series/5/stop": () => {
        actives = [];
        return json({ arret: "Interrompue" });
      },
    });
    renderApp("/administration");

    const serie = await screen.findByRole("article", { name: "Série 5" });
    await userEvent.click(within(serie).getByRole("button", { name: "Interrompre la série" }));

    const confirmation = await screen.findByRole("dialog");
    expect(within(confirmation).getByText(/games jouées restent/i)).toBeInTheDocument();
    expect(api.mock.calls.some(([req]) => (req as Request).url.endsWith("/series/5/stop"))).toBe(false);
    await userEvent.click(within(confirmation).getByRole("button", { name: "Interrompre" }));

    expect(await screen.findByText("Aucune série en cours.")).toBeInTheDocument();
  });

  it("ne fait rien quand la confirmation d'interruption est annulée", async () => {
    const api = mockApi({
      "GET /auth/me": admin(),
      ...calme,
      "GET /series/active": { series: [series()] },
      "POST /series/5/stop": json({ arret: "Interrompue" }),
    });
    renderApp("/administration");

    const serie = await screen.findByRole("article", { name: "Série 5" });
    await userEvent.click(within(serie).getByRole("button", { name: "Interrompre la série" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Annuler" }));

    expect(api.mock.calls.some(([req]) => (req as Request).url.endsWith("/series/5/stop"))).toBe(false);
  });

  describe("onglet Joueurs", () => {
    it("réduit la liste au fil de la saisie, sans tenir compte de la casse", async () => {
      mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice" }), player({ id: 2, prenom: "Bastien" })],
        "GET /players/1/cost": cost(),
        "GET /players/2/cost": cost({ playerId: 2, name: "Bastien" }),
      });
      renderApp("/administration?onglet=joueurs");

      await screen.findByRole("slider", { name: "Cost de Alice" });
      await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher un joueur" }), "BAST");

      expect(screen.getByRole("slider", { name: "Cost de Bastien" })).toBeInTheDocument();
      expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    });

    it("affiche un message quand aucun joueur ne correspond", async () => {
      mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice" })],
        "GET /players/1/cost": cost(),
      });
      renderApp("/administration?onglet=joueurs");

      await screen.findByRole("slider", { name: "Cost de Alice" });
      await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher un joueur" }), "zzz");

      expect(screen.getByText("Aucun joueur ne correspond.")).toBeInTheDocument();
      expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    });

    it("règle le cost sur la barre du joueur, l'enregistre et montre la source", async () => {
      let courant = cost({ costDeDepart: 5.4, sourceDuCostDeDepart: "RangSoloQ" });
      const api = mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice" })],
        "GET /players/1/cost": () => json(courant),
        "PUT /players/1/cost": async (request) => {
          expect(await request.json()).toEqual({ cost: 5.7 });
          courant = cost({ costDeDepart: 5.7, sourceDuCostDeDepart: "FixeParAdmin" });
          return new Response(null, { status: 200 });
        },
      });
      renderApp("/administration?onglet=joueurs");

      expect(await screen.findByText("Calculé")).toBeInTheDocument();
      expect(screen.getByLabelText("Cost de départ de Alice")).toHaveTextContent("S5,4");
      expect(screen.queryByRole("button", { name: "Enregistrer" })).not.toBeInTheDocument();

      const barre = screen.getByRole("slider", { name: "Cost de Alice" });
      expect(barre).toHaveAttribute("min", "1");
      expect(barre).toHaveAttribute("max", "6");
      fireEvent.change(barre, { target: { value: "5.7" } });
      expect(screen.getByLabelText("Cost de départ de Alice")).toHaveTextContent("SS5,7");
      const modifies = screen.getByRole("region", { name: "Costs modifiés" });
      expect(modifies).toHaveTextContent("Alice 5,4 devient 5,7");
      await userEvent.click(within(modifies).getByRole("button", { name: "Enregistrer" }));

      expect(await screen.findByText("Fixé à la main")).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Costs modifiés" })).not.toBeInTheDocument();
      expect(api.mock.calls.some(([req]) => (req as Request).method === "PUT")).toBe(true);
    });

    it("remet un joueur à son cost enregistré, ou tous d'un coup", async () => {
      mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice" }), player({ id: 2, prenom: "Bastien" })],
        "GET /players/1/cost": cost({ costDeDepart: 3 }),
        "GET /players/2/cost": cost({ playerId: 2, costDeDepart: 2 }),
      });
      renderApp("/administration?onglet=joueurs");
      expect(await screen.findAllByText("Calculé")).toHaveLength(2);
      const barre = (nom: string) => screen.getByRole("slider", { name: `Cost de ${nom}` });
      fireEvent.change(barre("Alice"), { target: { value: "4" } });
      fireEvent.change(barre("Bastien"), { target: { value: "4" } });

      await userEvent.click(screen.getByRole("button", { name: "Remettre Alice à 3,0" }));
      expect(barre("Alice")).toHaveValue("3");
      expect(barre("Bastien")).toHaveValue("4");

      await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
      expect(barre("Bastien")).toHaveValue("2");
    });

    it("affiche quinze joueurs par page, et garde les réglages d'une page à l'autre", async () => {
      const joueurs = Array.from({ length: 16 }, (_, i) => player({ id: i + 1, prenom: `Joueur${i + 1}`, currentCost: 3 }));
      mockApi({ "GET /auth/me": admin(), ...calme, "GET /players": joueurs });
      renderApp("/administration?onglet=joueurs");

      fireEvent.change(await screen.findByRole("slider", { name: "Cost de Joueur1" }), { target: { value: "5" } });
      expect(screen.getAllByRole("slider")).toHaveLength(15);
      await userEvent.click(screen.getByRole("button", { name: "Page 2" }));

      expect(screen.getByRole("slider", { name: "Cost de Joueur16" })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Costs modifiés" })).toHaveTextContent("Joueur1 3,0 devient 5,0");
    });

    const ouvrirLaFiche = async (routes: Parameters<typeof mockApi>[0] = {}) => {
      const api = mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice", riotId: "Alice#EUW" })],
        "GET /players/1/cost": cost(),
        "GET /players/peak/saisons": { saisons: ["S26"], courante: "S26" },
        "GET /utilisateurs": [],
        ...routes,
      });
      renderApp("/administration?onglet=joueurs");
      await userEvent.click(await screen.findByRole("button", { name: "Modifier la fiche de Alice" }));
      return { api, fiche: screen.getByRole("region", { name: "Fiche de Alice" }) };
    };
    const compte = (discordUserId: string, username: string, playerId: number | null) => ({
      discordUserId,
      username,
      avatarUrl: null,
      role: "Utilisateur" as const,
      promotedBy: null,
      promotedAt: null,
      playerId,
    });

    it("change le prénom et le compte Riot, et laisse la fiche ouverte", async () => {
      let alice = player({ id: 1, prenom: "Alice", riotId: "Alice#EUW" });
      const { fiche } = await ouvrirLaFiche({
        "GET /players": () => json([alice]),
        "PUT /players/1": async (request) => {
          expect(await request.json()).toEqual({ prenom: "Alix", riotId: "Smurf#EUW" });
          alice = player({ id: 1, prenom: "Alix", riotId: "Smurf#EUW" });
          return json(alice);
        },
      });
      expect(within(fiche).queryByRole("button", { name: "Enregistrer l'identité" })).not.toBeInTheDocument();

      await userEvent.clear(within(fiche).getByLabelText("Prénom"));
      await userEvent.type(within(fiche).getByLabelText("Prénom"), "Alix");
      await userEvent.clear(within(fiche).getByLabelText("Compte Riot"));
      await userEvent.type(within(fiche).getByLabelText("Compte Riot"), "Smurf#EUW");
      await userEvent.click(within(fiche).getByRole("button", { name: "Enregistrer l'identité" }));

      const apres = await screen.findByRole("region", { name: "Fiche de Alix" });
      expect(within(apres).getByLabelText("Compte Riot")).toHaveValue("Smurf#EUW");
      expect(within(apres).queryByRole("button", { name: "Enregistrer l'identité" })).not.toBeInTheDocument();
    });

    it("montre le refus d'un compte Riot et garde la saisie", async () => {
      const { fiche } = await ouvrirLaFiche({ "PUT /players/1": problem(409, "Ce compte Riot est déjà celui d'un autre joueur.") });

      await userEvent.clear(within(fiche).getByLabelText("Compte Riot"));
      await userEvent.type(within(fiche).getByLabelText("Compte Riot"), "Bob#EUW");
      await userEvent.click(within(fiche).getByRole("button", { name: "Enregistrer l'identité" }));

      expect(await within(fiche).findByText("Ce compte Riot est déjà celui d'un autre joueur.")).toBeInTheDocument();
      expect(within(fiche).getByLabelText("Compte Riot")).toHaveValue("Bob#EUW");
    });

    it("retire un joueur après une confirmation qui rappelle que ses games restent", async () => {
      let joueurs = [player({ id: 1, prenom: "Alice" }), player({ id: 2, prenom: "Bob" })];
      const { fiche } = await ouvrirLaFiche({
        "GET /players": () => json(joueurs),
        "DELETE /players/1": () => {
          joueurs = joueurs.slice(1);
          return new Response(null, { status: 204 });
        },
      });

      await userEvent.click(within(fiche).getByRole("button", { name: "Retirer ce joueur" }));
      const dialogue = await screen.findByRole("dialog", { name: "Retirer Alice ?" });
      expect(within(dialogue).getByText(/Ses games et ses stats restent/)).toBeInTheDocument();
      await userEvent.click(within(dialogue).getByRole("button", { name: "Annuler" }));
      expect(screen.getByRole("listitem", { name: "Alice" })).toBeInTheDocument();

      await userEvent.click(within(fiche).getByRole("button", { name: "Retirer ce joueur" }));
      await userEvent.click(await screen.findByRole("button", { name: "Retirer Alice" }));

      await waitFor(() => expect(screen.queryByRole("listitem", { name: "Alice" })).not.toBeInTheDocument());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("listitem", { name: "Bob" })).toBeInTheDocument();
    });

    it("dit pourquoi un joueur d'une série en cours ne se retire pas", async () => {
      const { fiche } = await ouvrirLaFiche({ "DELETE /players/1": problem(409, "Ce joueur est dans une série en cours.") });

      await userEvent.click(within(fiche).getByRole("button", { name: "Retirer ce joueur" }));
      await userEvent.click(await screen.findByRole("button", { name: "Retirer Alice" }));

      expect(await screen.findByText("Ce joueur est dans une série en cours.")).toBeInTheDocument();
    });

    it("retire la photo et la bannière choisies par un compte, et le bouton disparaît", async () => {
      let choisies = true;
      const { fiche } = await ouvrirLaFiche({
        "GET /utilisateurs": () => json([{ ...compte("11", "alice_disc", 1), imagesChoisies: choisies }]),
        "DELETE /utilisateurs/11/images": () => {
          choisies = false;
          return new Response(null, { status: 204 });
        },
      });

      await userEvent.click(await within(fiche).findByRole("button", { name: "Retirer la photo et la bannière de alice_disc" }));

      await waitFor(() => expect(within(fiche).queryByRole("button", { name: /Retirer la photo/ })).not.toBeInTheDocument());
    });

    it("délie un compte Discord et en lie un autre, parmi ceux qui n'ont pas de joueur", async () => {
      let comptes = [compte("11", "alice_disc", 1), compte("12", "libre", null), compte("13", "bob_disc", 2)];
      const { fiche } = await ouvrirLaFiche({
        "GET /utilisateurs": () => json(comptes),
        "DELETE /players/1/discords/11": () => {
          comptes = comptes.map((c) => (c.discordUserId === "11" ? { ...c, playerId: null } : c));
          return json({ success: true });
        },
        "PUT /players/1/discords/12": () => {
          comptes = comptes.map((c) => (c.discordUserId === "12" ? { ...c, playerId: 1 } : c));
          return json({ success: true });
        },
      });
      const lies = within(fiche).getByRole("list", { name: "Comptes Discord de Alice" });
      expect(await within(lies).findByText("alice_disc")).toBeInTheDocument();
      const choix = within(fiche).getByLabelText("Lier un compte Discord à Alice");
      expect(within(choix).queryByRole("option", { name: "bob_disc" })).not.toBeInTheDocument();

      await userEvent.selectOptions(choix, "libre");
      expect(await within(lies).findByText("libre")).toBeInTheDocument();
      await userEvent.click(within(lies).getByRole("button", { name: "Délier alice_disc" }));
      await waitFor(() => expect(within(lies).queryByText("alice_disc")).not.toBeInTheDocument());
    });

    it("renseigne le peak d'un joueur qui n'en a pas", async () => {
      const api = mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice", peakTier: null, peakLp: 0 })],
        "GET /players/1/cost": cost(),
        "GET /players/peak/saisons": { saisons: ["S24", "S25", "S26"], courante: "S26" },
        "POST /players/1/peak": async (request) => {
          expect(await request.json()).toMatchObject({ peakTier: "DIAMOND", peakDivision: 2, peakSeason: "S25", peakLp: 45 });
          return new Response(null, { status: 200 });
        },
      });
      renderApp("/administration?onglet=joueurs");

      await userEvent.click(await screen.findByRole("button", { name: "Peak de Alice : à renseigner" }));
      const ligne = screen.getByRole("region", { name: "Fiche de Alice" });
      await userEvent.click(await within(ligne).findByRole("button", { name: "Diamond" }));
      await userEvent.click(within(ligne).getByRole("button", { name: "II" }));
      await userEvent.click(await within(ligne).findByRole("button", { name: "S25" }));
      await userEvent.clear(within(ligne).getByLabelText("LP du peak"));
      await userEvent.type(within(ligne).getByLabelText("LP du peak"), "45");
      await userEvent.click(within(ligne).getByRole("button", { name: "Enregistrer le peak" }));

      await waitFor(() => expect(api.mock.calls.some(([req]) => (req as Request).method === "POST")).toBe(true));
    });

    it("efface le peak existant", async () => {
      const api = mockApi({
        "GET /auth/me": admin(),
        ...calme,
        "GET /players": [player({ id: 1, prenom: "Alice", peakTier: "DIAMOND", peakDivision: 1, peakLp: 45, peakSeason: "S25" })],
        "GET /players/1/cost": cost(),
        "GET /players/peak/saisons": { saisons: ["S24", "S25", "S26"], courante: "S26" },
        "DELETE /players/1/peak": new Response(null, { status: 200 }),
      });
      renderApp("/administration?onglet=joueurs");

      await userEvent.click(await screen.findByRole("button", { name: "Peak de Alice : Diamond I" }));
      const ligne = screen.getByRole("region", { name: "Fiche de Alice" });
      expect(await within(ligne).findByRole("button", { name: "Diamond" })).toHaveAttribute("aria-pressed", "true");
      expect(within(ligne).getByLabelText("LP du peak")).toHaveValue(45);
      await userEvent.click(within(ligne).getByRole("button", { name: "Effacer le peak" }));

      await waitFor(() => expect(api.mock.calls.some(([req]) => (req as Request).method === "DELETE")).toBe(true));
    });
  });
});

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { json, mockApi, problem } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const joueurs = [player({ id: 1, prenom: "Alice" }), player({ id: 2, prenom: "Bob", riotId: "Bob#EUW" })];

const stats = {
  gamesJouees: 38,
  victoires: 22,
  defaites: 16,
  winrate: 57.9,
  kda: 3.4,
  killsMoyens: 6,
  mortsMoyennes: 4,
  assistsMoyens: 8,
  csParMinute: null,
  participationAuxKills: 62,
  degatsMoyens: null,
  degatsParMinute: null,
  noteMoyenne: 71,
  gamesNotees: 30,
};

const fiche = (overrides = {}) => ({
  playerId: 1,
  prenom: "Alice",
  riotId: "Alice#EUW",
  discord: null,
  comptesDiscord: [],
  cost: 4.6,
  soloQ: null,
  flex: null,
  stats,
  champions: [],
  roles: [],
  games: [
    {
      gameId: 31,
      seriesId: 5,
      playedAt: "2026-10-17T20:00:00Z",
      equipe: "A",
      victoire: true,
      dureeSecondes: 1800,
      championId: "LeeSin",
      role: "Jungle",
      stats: { kills: 11, deaths: 3, assists: 9 },
      performance: { note: 86, role: "Jungle", sourceDuRole: "Position", composantes: [] },
      dofd: false,
    },
    {
      gameId: 30,
      seriesId: 5,
      playedAt: "2026-10-16T20:00:00Z",
      equipe: "B",
      victoire: false,
      dureeSecondes: 1700,
      championId: "LeeSin",
      role: "Jungle",
      stats: { kills: 2, deaths: 8, assists: 3 },
      performance: { note: 40, role: "Jungle", sourceDuRole: "Position", composantes: [] },
      dofd: true,
    },
    {
      gameId: 29,
      seriesId: 4,
      playedAt: "2026-10-15T20:00:00Z",
      equipe: "A",
      victoire: true,
      dureeSecondes: 1600,
      championId: "LeeSin",
      role: "Jungle",
      stats: { kills: 5, deaths: 4, assists: 6 },
      performance: { note: 60, role: "Jungle", sourceDuRole: "Position", composantes: [] },
      dofd: false,
    },
  ],
  titres: { dofd: 2 },
  ...overrides,
});

const lie = player({
  id: 1,
  currentCost: 4.4,
  costEvolution: 0.3,
  mainRole: "JUNGLE",
  rankTier: "EMERALD",
  rankDivision: 2,
  lp: 47,
  peakTier: "DIAMOND",
  peakDivision: 4,
  peakSeason: "S25",
  peakLp: 10,
});

type Routes = Parameters<typeof mockApi>[0];

const routes = (extra: Routes = {}): Routes => ({
  "GET /auth/me": user({ username: "Sam", role: "Administrateur", bannerColor: "#336699" }),
  "GET /players": joueurs,
  "GET /players/me": lie,
  "GET /players/1/fiche": fiche(),
  "GET /players/1/cost/historique": {
    playerId: 1,
    mois: [
      { mois: "2026-09-01", cost: 4.3, costDeDepart: null, gamesTerminees: 3, victoires: 2, noteMoyenne: null },
      { mois: "2026-10-01", cost: 4.6, costDeDepart: null, gamesTerminees: 3, victoires: 2, noteMoyenne: null },
    ],
  },
  "GET /champions": [{ id: "LeeSin", key: "64", name: "Lee Sin", imageUrl: "https://dd/lee.png" }],
  "GET /players/peak/saisons": { saisons: ["S24", "S25", "S26"], courante: "S26" },
  ...extra,
});

describe("Profil (variante A3)", () => {
  it("ne montre que la vue privée : compte Discord, Joueur lié et résumé, sans ce que le profil public porte déjà", async () => {
    mockApi(routes());
    renderApp("/compte");

    expect(await screen.findByRole("heading", { name: /^Sam\s*Admin$/ })).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "Joueur lié" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Ce que les autres voient" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Mon cost" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Mes customs" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Dernières games" })).not.toBeInTheDocument();
  });

  it("résume en trois chiffres (rang, cost, note moyenne) et mène au profil public", async () => {
    mockApi(routes());
    renderApp("/compte");

    const resume = await screen.findByRole("region", { name: "Ce que les autres voient" });
    expect(within(resume).getByText("Emerald II · 47 LP")).toBeInTheDocument();
    expect(within(resume).getByText(/4,4/)).toBeInTheDocument();
    expect(await within(resume).findByText("71")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir mon profil public" })).toHaveAttribute("href", "/joueurs/1");
  });

  it("illustre chaque tuile : emblème de palier, logo de file, pièce du cost, anneau de note et rôle principal", async () => {
    mockApi(routes({ "GET /players/me": { ...lie, flexRankTier: "GOLD", flexRankDivision: 1, flexLp: 12 } }));
    renderApp("/compte");

    const resume = await screen.findByRole("region", { name: "Ce que les autres voient" });
    const rang = within(resume).getByRole("group", { name: "Classé Solo" });
    expect(within(rang).getByRole("img", { name: "Emblème Emerald" })).toHaveAttribute(
      "src",
      "https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/emerald.png",
    );
    expect(within(rang).getByText("Emerald II · 47 LP")).toBeInTheDocument();
    const flex = within(resume).getByRole("group", { name: "Flex" });
    const emblemeFlex = within(flex).getByRole("img", { name: "Emblème Gold" });
    expect(emblemeFlex).toHaveClass("size-12", "object-contain");
    fireEvent.error(emblemeFlex);
    expect(within(flex).queryByRole("img", { name: "Emblème Gold" })).not.toBeInTheDocument();
    expect(within(resume).getByRole("group", { name: "Cost" })).toBeInTheDocument();
    expect(await within(resume).findByRole("img", { name: "Note 71 sur 100" })).toBeInTheDocument();
    const role = within(resume).getByRole("group", { name: "Rôle principal" });
    expect(within(role).getByRole("img", { name: "Jungle" })).toBeInTheDocument();
  });

  it("masque les tuiles sans donnée : ni Flex, ni rang, ni rôle, ni note", async () => {
    mockApi(
      routes({
        "GET /players/me": { ...lie, rankTier: null, rankDivision: null, lp: null, mainRole: null },
        "GET /players/1/fiche": fiche({ stats: { ...fiche().stats, noteMoyenne: null } }),
      }),
    );
    renderApp("/compte");

    const resume = await screen.findByRole("region", { name: "Ce que les autres voient" });
    expect(within(resume).getByRole("group", { name: "Cost" })).toBeInTheDocument();
    expect(within(resume).queryByRole("group", { name: "Classé Solo" })).not.toBeInTheDocument();
    expect(within(resume).queryByRole("group", { name: "Flex" })).not.toBeInTheDocument();
    expect(within(resume).queryByRole("group", { name: "Rôle principal" })).not.toBeInTheDocument();
    expect(within(resume).queryByRole("group", { name: "Note moyenne" })).not.toBeInTheDocument();
  });

  it("donne les accès rapides Administration et Administrateurs à un Administrateur", async () => {
    mockApi(routes());
    renderApp("/compte");

    const acces = await screen.findByRole("region", { name: "Accès rapides" });
    expect(within(acces).getByRole("link", { name: /Administration/ })).toHaveAttribute("href", "/administration");
    expect(within(acces).getByRole("link", { name: /Administrateurs/ })).toHaveAttribute(
      "href",
      "/administration?onglet=administrateurs",
    );
  });

  it("donne aussi les accès rapides à un Superadministrateur, mais pas à un Utilisateur", async () => {
    mockApi(routes({ "GET /auth/me": user({ role: "Superadministrateur", isAdmin: true }) }));
    const { unmount } = renderApp("/compte");
    expect(await screen.findByRole("region", { name: "Accès rapides" })).toBeInTheDocument();
    unmount();

    mockApi(routes({ "GET /auth/me": user() }));
    renderApp("/compte");
    await screen.findByRole("region", { name: "Joueur lié" });
    expect(screen.queryByRole("region", { name: "Accès rapides" })).not.toBeInTheDocument();
  });

  it("affiche « Superadmin » pour un Superadministrateur et aucun badge pour un utilisateur", async () => {
    mockApi(routes({ "GET /auth/me": user({ role: "Superadministrateur", isAdmin: true }) }));
    const { unmount } = renderApp("/compte");
    expect(await screen.findByText("Superadmin")).toBeInTheDocument();
    unmount();

    mockApi(routes({ "GET /auth/me": user() }));
    renderApp("/compte");
    await screen.findByRole("heading", { name: "Thomas" });
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
    expect(screen.queryByText("Superadmin")).not.toBeInTheDocument();
  });

  it("affiche la bannière Discord quand l'URL est fournie", async () => {
    mockApi(routes({ "GET /auth/me": user({ bannerUrl: "https://cdn.discordapp.com/banners/1/b.png" }) }));
    renderApp("/compte");

    expect(await screen.findByRole("img", { name: "Bannière Discord" })).toHaveAttribute(
      "src",
      "https://cdn.discordapp.com/banners/1/b.png",
    );
  });

  it("change la photo pour un champion, et n'envoie que ce qui a changé", async () => {
    let photo = "https://cdn.discordapp.com/embed/avatars/1.png";
    const recus: unknown[] = [];
    mockApi(
      routes({
        "GET /auth/me": () => json(user({ username: "Sam", avatarUrl: photo })),
        "PUT /profil/images/Photo": async (r) => {
          recus.push(await r.json());
          photo = "https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/LeeSin_0.jpg";
          return new Response(null, { status: 204 });
        },
      }),
    );
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Changer la photo" }));
    await userEvent.click(await screen.findByRole("button", { name: "Un champion" }));
    await userEvent.click(await screen.findByRole("button", { name: "Lee Sin" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(recus).toEqual([{ source: "Champion", championId: "LeeSin", skin: 0, image: null }]);
  });

  it("part de l'icône Riot et permet de préférer sa photo Discord", async () => {
    const icone = "https://exemple.test/profile-icons/29.jpg";
    const recus: unknown[] = [];
    mockApi(
      routes({
        "GET /auth/me": user({ avatarUrl: icone, iconeRiotUrl: icone, discordAvatarUrl: "https://cdn.discordapp.com/avatars/1/a.png" }),
        "PUT /profil/images/Photo": async (r) => {
          recus.push(await r.json());
          return new Response(null, { status: 204 });
        },
      }),
    );
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Changer la photo" }));
    expect(await screen.findByRole("button", { name: "Icône Riot" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Discord" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(recus).toEqual([{ source: "Discord", championId: null, skin: 0, image: null }]));
  });

  it("garde la fenêtre ouverte et dit pourquoi quand l'image est refusée", async () => {
    mockApi(routes({ "PUT /profil/images/Photo": problem(400, "L'image est trop lourde : 2 Mo au maximum.") }));
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Changer la photo" }));
    await userEvent.click(await screen.findByRole("button", { name: "Un champion" }));
    await userEvent.click(await screen.findByRole("button", { name: "Lee Sin" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("L'image est trop lourde : 2 Mo au maximum.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("rafraîchit depuis Discord par une navigation complète, pas par un fetch", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const fetchMock = mockApi(routes());
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Rafraîchir depuis Discord" }));

    expect(assign).toHaveBeenCalledWith("/api/auth/discord/refresh?returnUrl=%2Fcompte");
    expect(fetchMock.mock.calls.some(([r]) => new URL((r as Request).url).pathname.includes("/discord/refresh"))).toBe(false);
  });

  it("montre le Joueur lié avec le rôle principal et le peak avec sa saison", async () => {
    mockApi(routes());
    renderApp("/compte");

    const joueur = await screen.findByRole("region", { name: "Joueur lié" });
    expect(within(joueur).getByText("Alice#EUW")).toBeInTheDocument();
    expect(within(joueur).getByText("Jungle")).toBeInTheDocument();
    expect(within(joueur).getByText("Diamond IV · 10 LP")).toBeInTheDocument();
    expect(within(joueur).getByText("S25")).toBeInTheDocument();
  });

  it("liste les autres Comptes Discord liés au même Joueur, marque le principal et prévient que le lien n'est pas vérifié", async () => {
    mockApi(
      routes({
        "GET /players/1/fiche": fiche({
          discord: { discordId: "2002", username: "Nono", avatarUrl: null, principal: true },
          comptesDiscord: [
            { discordId: "2002", username: "Nono", avatarUrl: null, principal: true },
            { discordId: "1001", username: "Sam", avatarUrl: null, principal: false },
          ],
        }),
      }),
    );
    renderApp("/compte");

    const joueur = await screen.findByRole("region", { name: "Joueur lié" });
    const comptes = await within(joueur).findByRole("list", { name: "Comptes Discord liés" });
    const lignes = within(comptes).getAllByRole("listitem");
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toHaveTextContent("Nono");
    expect(lignes[0]).toHaveTextContent("Principal");
    expect(lignes[1]).toHaveTextContent("Sam");
    expect(lignes[1]).toHaveTextContent("toi");
    expect(lignes[1]).not.toHaveTextContent("Principal");
    expect(within(joueur).getByText(/Le lien n'est pas vérifié/)).toBeInTheDocument();
  });

  it("prévient aussi, avant de lier, que n'importe quel Discord peut se lier à n'importe quel joueur", async () => {
    mockApi(routes({ "GET /players/me": problem(404, "Aucun joueur n'est lié à ton compte Discord.") }));
    renderApp("/compte");

    expect(await screen.findByText(/Le lien n'est pas vérifié/)).toBeInTheDocument();
  });

  it("efface le peak après confirmation", async () => {
    let efface = false;
    mockApi(
      routes({
        "GET /players/me": () => json(efface ? { ...lie, peakTier: null, peakDivision: null, peakSeason: null, peakLp: 0 } : lie),
        "DELETE /players/peak": () => {
          efface = true;
          return json({ success: true });
        },
      }),
    );
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Effacer mon peak" }));
    const dialogue = await screen.findByRole("dialog");
    expect(dialogue).toHaveTextContent("Effacer mon peak ?");
    await userEvent.click(within(dialogue).getByRole("button", { name: "Effacer" }));

    await waitFor(() => expect(efface).toBe(true));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Effacer mon peak" })).not.toBeInTheDocument());
  });

  it("n'efface pas le peak quand on annule la confirmation", async () => {
    let appele = false;
    mockApi(routes({ "DELETE /players/peak": () => { appele = true; return json({ success: true }); } }));
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Effacer mon peak" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Annuler" }));

    expect(appele).toBe(false);
    expect(screen.getByRole("button", { name: "Effacer mon peak" })).toBeInTheDocument();
  });

  it("règle le peak avec sa saison depuis le Profil", async () => {
    let body: unknown;
    mockApi(
      routes({
        "POST /players/peak": async (request) => {
          body = await request.json();
          return json({ ok: true });
        },
      }),
    );
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Régler mon peak" }));
    await userEvent.click(await screen.findByRole("button", { name: "S24" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer le peak" }));

    await waitFor(() => expect(body).toMatchObject({ peakTier: "DIAMOND", peakDivision: 4, peakSeason: "S24" }));
  });

  it("délie le Joueur après confirmation, puis invite à lier son compte", async () => {
    let estLie = true;
    mockApi(
      routes({
        "GET /players/me": () => (estLie ? json(lie) : problem(404, "Aucun joueur n'est lié à ton compte Discord.")),
        "DELETE /players/link": () => {
          estLie = false;
          return json({ success: true });
        },
      }),
    );
    renderApp("/compte");

    await userEvent.click(await screen.findByRole("button", { name: "Me délier" }));
    const dialogue = await screen.findByRole("dialog");
    expect(dialogue).toHaveTextContent("Le joueur et ses stats restent");
    await userEvent.click(within(dialogue).getByRole("button", { name: "Délier" }));

    expect(await screen.findByText("Aucun joueur n'est lié à ton compte Discord.")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Chercher un joueur" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ce que les autres voient" })).not.toBeInTheDocument();
  });

  it("change de joueur depuis le formulaire de liaison", async () => {
    let body: unknown;
    mockApi(
      routes({
        "POST /players/link": async (request) => {
          body = await request.json();
          return json({ success: true });
        },
      }),
    );
    renderApp("/compte");

    expect(screen.queryByRole("searchbox", { name: "Chercher un joueur" })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Changer de joueur" }));
    await userEvent.click(await screen.findByRole("button", { name: "Lier Bob" }));

    await waitFor(() => expect(body).toEqual({ playerId: 2 }));
  });

  it("masque les tuiles sans donnée dans le résumé et affiche « – » dans le Joueur lié, jamais 0", async () => {
    mockApi(
      routes({
        "GET /players/me": player({ id: 1, currentCost: 3, costEvolution: null, mainRole: null, rankTier: null, lp: null }),
        "GET /players/1/fiche": fiche({
          stats: { ...stats, gamesJouees: 0, winrate: null, kda: null, noteMoyenne: null, participationAuxKills: null },
          games: [],
        }),
      }),
    );
    renderApp("/compte");

    const resume = await screen.findByRole("region", { name: "Ce que les autres voient" });
    expect(within(resume).queryByText("0")).not.toBeInTheDocument();
    expect(within(resume).queryByText("–")).not.toBeInTheDocument();
    const joueur = screen.getByRole("region", { name: "Joueur lié" });
    expect(within(joueur).getAllByText("–").length).toBeGreaterThanOrEqual(2);
  });

  it("propose le thème et la déconnexion dans les préférences", async () => {
    mockApi(routes({ "POST /auth/logout": json({ success: true }) }));
    renderApp("/compte");

    const prefs = await screen.findByRole("region", { name: "Préférences" });
    await userEvent.click(within(prefs).getByRole("button", { name: "Clair" }));
    expect(document.documentElement).not.toHaveClass("dark");
    await userEvent.click(within(prefs).getByRole("button", { name: "Sombre" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(within(prefs).getByRole("button", { name: "Se déconnecter" })).toBeInTheDocument();
  });
});

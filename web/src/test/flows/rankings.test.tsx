import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockApi } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const players = [
  player({ id: 1, prenom: "Alice", rankTier: "GOLD", rankDivision: 4, lp: 0, currentCost: 2, costEvolution: -0.3 }),
  player({ id: 2, prenom: "Bob", mainRole: "JUNGLE", rankTier: "GOLD", rankDivision: 2, lp: 0, currentCost: 3, costEvolution: 0 }),
  player({
    id: 3,
    prenom: "Chloé",
    rankTier: "SILVER",
    rankDivision: 1,
    lp: 0,
    peakTier: "PLATINUM",
    peakDivision: 3,
    peakLp: 0,
    peakSeason: "S24",
    currentCost: 6,
    costEvolution: 0.4,
  }),
  player({ id: 4, prenom: "Dan", rankTier: null, rankDivision: null, lp: null, currentCost: 1, costEvolution: null }),
  player({ id: 5, prenom: "Éva", rankTier: "GOLD", rankDivision: 3, lp: 0, currentCost: 4.5, costEvolution: 1.2 }),
];

const vise = () => screen.findByRole("region", { name: "Joueur visé" });
/** Les rangs de la tier list SoloQ, avec les prénoms de leurs lames. */
const rangs = async () =>
  new Map(
    (await screen.findAllByRole("region", { name: /^Rang / })).map((r) => [
      r.getAttribute("aria-label"),
      within(r).queryAllByRole("link").map((l) => l.querySelector(".titre.truncate")!.textContent),
    ]),
  );
const marches = async () =>
  (await screen.findAllByRole("region", { name: /^Marche / })).map((m) => [
    m.getAttribute("aria-label"),
    within(m).queryAllByRole("link").map((l) => l.lastElementChild!.textContent),
  ]);

describe("Joueurs en escalier", () => {
  beforeEach(() => {
    mockApi({ "GET /auth/me": user(), "GET /players": players });
  });

  it("opens on the six cost steps from D to SS, each player standing on the step of their tier", async () => {
    renderApp("/joueurs");

    expect(await marches()).toEqual([
      ["Marche D", ["Dan"]],
      ["Marche C", ["Alice"]],
      ["Marche B", ["Bob"]],
      ["Marche A", []],
      ["Marche S", ["Éva"]],
      ["Marche SS", ["Chloé"]],
    ]);
  });

  it("shows the best player first, with cost, month trend and peak, then the hovered one", async () => {
    renderApp("/joueurs");

    expect(await vise()).toHaveTextContent("Chloé");
    expect(await vise()).toHaveTextContent("6,00");
    expect(within(await vise()).getByLabelText("Évolution du cost : +0,40")).toBeInTheDocument();
    expect(await vise()).toHaveTextContent("SoloQ, peak S24");

    await userEvent.hover(screen.getByRole("link", { name: "Alice" }));
    expect(await vise()).toHaveTextContent("Alice");
    expect(within(await vise()).getByLabelText("Évolution du cost : -0,30")).toBeInTheDocument();
    await userEvent.hover(screen.getByRole("link", { name: "Bob" }));
    expect(await vise()).toHaveTextContent("Bob");
    expect(within(await vise()).queryByLabelText(/^Évolution du cost/)).not.toBeInTheDocument();
    await userEvent.hover(screen.getByRole("link", { name: "Dan" }));
    expect(within(await vise()).queryByLabelText(/^Évolution du cost/)).not.toBeInTheDocument();
    expect(within(await vise()).getByRole("link", { name: "Ouvrir sa fiche" })).toHaveAttribute("href", "/joueurs/4");
  });

  it("shows a tapped player first, and opens their page on the second tap", async () => {
    const { router } = renderApp("/joueurs");
    const alice = await screen.findByRole("link", { name: "Alice" });
    const doigt = userEvent.setup();

    await doigt.pointer({ keys: "[TouchA]", target: alice });
    expect(await vise()).toHaveTextContent("Alice");
    expect(router.state.location.pathname).toBe("/joueurs");

    await doigt.pointer({ keys: "[TouchA]", target: alice });
    await waitFor(() => expect(router.state.location.pathname).toBe("/joueurs/1"));
  });

  it("points at the player found by the search", async () => {
    renderApp("/joueurs");

    await userEvent.type(await screen.findByRole("searchbox", { name: "Chercher un joueur" }), "bob");
    expect(await vise()).toHaveTextContent("Bob");
  });

  it("switches to SoloQ, kept in the URL, counting a better peak, and back", async () => {
    const { router } = renderApp("/joueurs");

    await userEvent.click(await screen.findByRole("button", { name: "SoloQ" }));
    await waitFor(() => expect(router.state.location.search).toEqual({ vue: "soloq" }));
    const parRang = await rangs();
    expect(parRang.get("Rang Platinum")).toEqual(["Chloé"]);
    expect(parRang.get("Rang Gold")).toEqual(["Bob", "Éva", "Alice"]);
    // Le rôle principal, à droite du prénom ; rien quand il n'est pas connu.
    expect(within(screen.getByRole("link", { name: /^Bob/ })).getByRole("img", { name: "Jungle" })).toBeInTheDocument();
    // Alice Gold IV, Éva Gold III, Bob Gold II et le peak Platinum de Chloé : entre Gold III et Gold II.
    const repere = within(screen.getByRole("region", { name: "Rang Gold" })).getByText("Médiane");
    expect(repere).toHaveTextContent("Médiane du groupe : Gold III · 50 LP");
    // Posé juste avant le premier joueur sous la médiane.
    expect(within(repere.closest("li")!).getByRole("link")).toHaveTextContent("Éva");
    expect(screen.getByRole("complementary", { name: "Médiane du groupe" })).toHaveTextContent("Gold III · 50 LP");

    await userEvent.click(screen.getByRole("button", { name: "Cost" }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("keeps the Grandmaster peak above a Master current rank with more LP", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [
        player({ id: 1, prenom: "Alice", rankTier: "MASTER", rankDivision: null, lp: 1700, peakTier: "GRANDMASTER", peakDivision: null, peakLp: 1100, peakSeason: "S25" }),
        player({ id: 2, prenom: "Bob", rankTier: "MASTER", rankDivision: null, lp: 1800 }),
      ],
    });
    renderApp("/joueurs?vue=soloq");

    const parRang = await rangs();
    expect(parRang.get("Rang Grandmaster")).toEqual(["Alice"]);
    expect(parRang.get("Rang Master")).toEqual(["Bob"]);
    expect(screen.getByRole("link", { name: /Alice/ })).toHaveTextContent("peak S25");
  });

  it("range chaque marche ligne par ligne, du meilleur en haut à gauche au plus bas en bas à droite", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [
        player({ id: 1, prenom: "Un", currentCost: 5.6 }),
        player({ id: 2, prenom: "Deux", currentCost: 5.7 }),
        player({ id: 3, prenom: "Trois", currentCost: 5.8, rankTier: "GOLD", rankDivision: 1, lp: 0 }),
        player({ id: 4, prenom: "Quatre", currentCost: 5.8, rankTier: "DIAMOND", rankDivision: 1, lp: 0 }),
        player({ id: 5, prenom: "Cinq", currentCost: 6 }),
      ],
    });
    renderApp("/joueurs");

    const marche = await screen.findByRole("region", { name: "Marche SS" });
    const lignes = new Map<Element, string[]>();
    for (const lien of within(marche).getAllByRole("link")) {
      const ligne = lien.parentElement!;
      lignes.set(ligne, [...(lignes.get(ligne) ?? []), lien.lastElementChild!.textContent!]);
    }
    expect([...lignes.values()]).toEqual([
      ["Cinq", "Quatre", "Trois"],
      ["Deux", "Un"],
    ]);
  });

  it("montre en fond la bannière du joueur visé, sinon son champion", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [
        player({ id: 1, prenom: "Alice", currentCost: 5, championFavori: "Zed", banniereUrl: "https://img.test/banniere.jpg", avatarUrl: "https://img.test/icone.png" }),
        player({ id: 2, prenom: "Bob", currentCost: 2, championFavori: "Jinx" }),
      ],
    });
    renderApp("/joueurs");

    await screen.findByRole("region", { name: "Joueur visé" });
    const fond = () => document.querySelector("img.croise")!.getAttribute("src");
    expect(fond()).toBe("https://img.test/banniere.jpg");
    await userEvent.hover(screen.getByRole("link", { name: "Bob" }));
    expect(fond()).toMatch(/centered\/Jinx_0\.jpg$/);
  });

  it("casse le fond en éclats, un par meilleur champion, avec le skin choisi en bannière", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [
        player({ id: 1, prenom: "Alice", currentCost: 5, meilleursChampions: ["Ahri", "Zed", "Jinx"], banniereUrl: "https://img.test/centered/Zed_3.jpg" }),
        player({ id: 2, prenom: "Bob", currentCost: 2, meilleursChampions: ["Lux"], banniereUrl: "https://img.test/banniere.jpg" }),
      ],
    });
    renderApp("/joueurs");

    await screen.findByRole("region", { name: "Joueur visé" });
    const eclats = () => [...document.querySelectorAll(".eclats img")].map((i) => i.getAttribute("src")!.split("/").at(-1));
    expect(eclats()).toEqual(["Ahri_0.jpg", "Zed_3.jpg", "Jinx_0.jpg"]);
    await userEvent.hover(screen.getByRole("link", { name: "Bob" }));
    expect(eclats()).toEqual(["Lux_0.jpg"]);
  });

  it("stays readable with 80 players: the crowded steps open the full list of their tier", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": Array.from({ length: 80 }, (_, i) => player({ id: i + 1, prenom: `J${i + 1}`, currentCost: i < 40 ? 6 : 1 })),
    });
    renderApp("/joueurs");

    expect((await screen.findAllByRole("link", { name: /^J\d+$/ })).length).toBeLessThan(40);
    await userEvent.click(within(screen.getByRole("region", { name: "Marche SS" })).getByRole("button", { name: /^Voir les \d+ autres joueurs/ }));
    expect(await screen.findByText(/^1 à 15 sur 40/)).toBeInTheDocument();
  });

  it("closes a crowded SoloQ rank on « +N », then opens it whole with its own search", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [
        ...Array.from({ length: 20 }, (_, i) => player({ id: i + 1, prenom: `Or${i + 1}`, riotId: `Or${i + 1}#EUW`, rankTier: "GOLD", rankDivision: 1, lp: 99 - i })),
        player({ id: 30, prenom: "Alice", rankTier: "SILVER" }),
      ],
    });
    renderApp("/joueurs?vue=soloq");

    const or = await screen.findByRole("region", { name: "Rang Gold" });
    const visibles = within(or).getAllByRole("link").length;
    expect(visibles).toBeLessThan(20);
    const reste = within(or).getByRole("button", { name: "Voir les 20 joueurs Gold" });
    expect(reste).toHaveTextContent(`+${20 - visibles}`);

    await userEvent.click(reste);
    expect(within(or).getAllByRole("link")).toHaveLength(20);
    await userEvent.type(within(or).getByRole("searchbox", { name: "Chercher dans Gold" }), "or17");
    expect(within(or).getAllByRole("link")).toHaveLength(1);
    // Les autres rangs ne bougent pas.
    expect(screen.getByRole("link", { name: /Alice/ })).toBeInTheDocument();

    await userEvent.click(within(or).getByRole("button", { name: "Réduire" }));
    expect(within(or).getAllByRole("link")).toHaveLength(visibles);
  });

  it("finds a player hidden behind « +N » from the page search", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": Array.from({ length: 20 }, (_, i) => player({ id: i + 1, prenom: `Or${i + 1}`, riotId: `Or${i + 1}#EUW`, rankTier: "GOLD", rankDivision: 1, lp: 99 - i })),
    });
    renderApp("/joueurs?vue=soloq");

    await userEvent.type(await screen.findByRole("searchbox", { name: "Chercher un joueur" }), "or20");
    expect(screen.getAllByRole("link", { name: /^Or/ })).toHaveLength(1);
    await userEvent.type(screen.getByRole("searchbox", { name: "Chercher un joueur" }), "zzz");
    expect(screen.getByText("Personne ne correspond")).toBeInTheDocument();
  });

  it("redirects the former rankings address", async () => {
    const { router } = renderApp("/classements?vue=soloq");
    await rangs();
    expect(router.state.location.pathname).toBe("/joueurs");
    expect(router.state.location.search).toEqual({ vue: "soloq" });
  });
});

describe("Joueurs, victoires", () => {
  const ligne = (playerId: number, prenom: string, gamesJouees: number, victoires: number) => ({
    playerId,
    prenom,
    riotId: `${prenom}#EUW`,
    gamesJouees,
    victoires,
    defaites: gamesJouees - victoires,
    winrate: (100 * victoires) / gamesJouees,
    avatarUrl: null,
  });

  it("ranks by winrate, without those who played fewer than ten games", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /classements/5v5": {
        joueurs: [ligne(1, "Alice", 9, 9), ligne(2, "Bob", 10, 5), ligne(3, "Chloé", 10, 8), ligne(4, "Dan", 20, 12), ligne(5, "Éva", 10, 3)],
      },
    });
    renderApp("/joueurs?vue=victoires");

    const podium = within(await screen.findByRole("list", { name: "Podium des victoires" })).getAllByRole("listitem");
    expect(podium.map((p) => p.textContent)).toEqual([
      expect.stringMatching(/Premier80 %Chloé/),
      expect.stringMatching(/Deuxième60 %Dan/),
      expect.stringMatching(/Troisième50 %Bob/),
    ]);
    expect(screen.getByRole("list", { name: "Suite du classement" })).toHaveTextContent("Éva");
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });
});

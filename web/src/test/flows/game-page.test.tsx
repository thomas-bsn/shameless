import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { mockApi, problem } from "@/test/api";
import { ORIGINE_VIDE, STATS_VIDES, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

type Details = Schemas["DetailsDuJoueur"];

const catalogue: Schemas["CatalogueDeJeu"] = {
  version: "16.1.1",
  champions: [
    {
      id: "Ahri",
      capacites: [
        { touche: "Q", name: "Orbe", iconUrl: "https://dd/ahri-q.png" },
        { touche: "W", name: "Feu de renard", iconUrl: "https://dd/ahri-w.png" },
        { touche: "E", name: "Charme", iconUrl: "https://dd/ahri-e.png" },
        { touche: "R", name: "Assaut", iconUrl: "https://dd/ahri-r.png" },
      ],
    },
  ],
  objets: [
    { id: 3006, name: "Bottes de berserker", iconUrl: "https://dd/3006.png" },
    { id: 3047, name: "Sandales de Mercure", iconUrl: "https://dd/3047.png" },
    { id: 1205, name: "Quête du rôle terminée", iconUrl: "https://dd/1205.png" },
    { id: 1202, name: "Quête du rôle en cours", iconUrl: "https://dd/1202.png" },
  ],
  sorts: [
    { id: 4, name: "Flash", iconUrl: "https://dd/flash.png" },
    { id: 14, name: "Embrasement", iconUrl: "https://dd/ignite.png" },
  ],
  arbres: [
    {
      id: 8100,
      name: "Domination",
      iconUrl: "https://dd/domination.png",
      runes: [
        { id: 8112, name: "Électrocution", iconUrl: "https://dd/electrocute.png" },
        { id: 8126, name: "Coup bas", iconUrl: "https://dd/cheap.png" },
      ],
    },
    { id: 8300, name: "Inspiration", iconUrl: "https://dd/inspiration.png", runes: [] },
  ],
};

const details = (overrides: Partial<Details> = {}): Details => ({
  role: "Mid",
  sourceDuRole: "Partie",
  items: [3006, 3047, null, null, null, null, null],
  objetDeRole: { id: 1205, etat: "Terminee" },
  spell1Id: 4,
  spell2Id: 14,
  perks: [8112, 8126, null, null, null, null],
  perkPrimaryStyle: 8100,
  perkSubStyle: 8300,
  csParMinute: 7.5,
  orParMinute: 420,
  degatsParMinute: 700,
  visionParMinute: 1.2,
  partDesDegats: 0.4,
  partDeLOr: 0.3,
  partDesKills: 0.65,
  participationAuxKills: 0.8,
  sortsLances: { q: 118, w: 87, e: 142, r: 9, d: 3, f: 2 },
  pings: {
    allIn: 0, assistMe: 10, basic: 0, command: 7, danger: 0, enemyMissing: 1, enemyVision: 0,
    getBack: 0, hold: 0, needVision: 0, onMyWay: 14, push: 0, retreat: 0, visionCleared: 0,
  },
  ...overrides,
});

const stats = (overrides: Partial<Schemas["StatsDuParticipant"]> = {}): Schemas["StatsDuParticipant"] => ({
  ...STATS_VIDES,
  kills: 7,
  deaths: 2,
  assists: 9,
  minionsKilled: 200,
  neutralMinionsKilled: 20,
  damageToChampions: 21000,
  physicalDamageToChampions: 15000,
  magicDamageToChampions: 5000,
  trueDamageToChampions: 1000,
  goldEarned: 14200,
  wardsPlaced: 11,
  wardsKilled: 4,
  controlWardsBought: 3,
  champLevel: 16,
  position: "Mid",
  ...overrides,
});

const participant = (
  playerId: number,
  prenom: string,
  overrides: Partial<Schemas["GameHistoryParticipantDto"]> = {},
): Schemas["GameHistoryParticipantDto"] => ({
  playerId,
  prenom,
  riotId: `${prenom}#EUW`,
  avatarUrl: null,
  rankTier: "GOLD",
  rankDivision: 2,
  cost: 3,
  championId: null,
  stats: stats(),
  performance: { note: 80, role: "Mid", sourceDuRole: "Partie", categories: [], adversaire: null, noteOrigine: null },
  champsCorriges: [],
  details: details(),
  place: null,
  badge: null,
  impact: null,
  ...ORIGINE_VIDE,
  ...overrides,
});

const objectifs = (overrides: Partial<Schemas["ObjectifsDEquipe"]> = {}): Schemas["ObjectifsDEquipe"] => ({
  dragonKills: 3,
  baronKills: 1,
  riftHeraldKills: 2,
  hordeKills: 4,
  towerKills: 9,
  inhibitorKills: 1,
  firstBlood: true,
  firstTower: false,
  firstInhibitor: true,
  ...overrides,
});

const recap = (overrides: Partial<Schemas["GameRecapResponse"]> = {}): Schemas["GameRecapResponse"] => ({
  id: 42,
  seriesId: null,
  gameNumber: 1,
  bestOf: 1,
  status: "completed",
  playedAt: "2026-10-16T20:30:00Z",
  completedAt: "2026-10-16T21:05:00Z",
  modifieeParAdminLe: null,
  teamASide: "red",
  teamBSide: "blue",
  winner: "B",
  teamAWins: 0,
  teamBWins: 1,
  seriesOutcome: "Gagnee",
  riotMatchId: "EUW1_1",
  match: { durationSeconds: 1800, gameMode: "CLASSIC", gameType: "CUSTOM_GAME", gameVersion: null },
  teamAObjectifs: objectifs({ dragonKills: 1 }),
  teamBObjectifs: objectifs(), chronologie: null,
  teamA: [
    participant(1, "Alice", { championId: "Ahri", place: 4, badge: "Ace" }),
    participant(3, "Chloé", {
      championId: "Jinx",
      place: 7,
      details: details({
        role: "Adc",
        items: [null, null, null, null, null, null, null],
        objetDeRole: { id: 1202, etat: "EnCours" },
        spell1Id: 999,
        perks: [777, null, null, null, null, null],
        sortsLances: null,
        pings: null,
      }),
    }),
  ],
  teamB: [
    participant(2, "Bob", { championId: "Darius", place: 1, badge: "MeilleurePerf", details: details({ role: "Top" }) }),
    participant(4, "Dan", { championId: "Leona", place: 10, details: details({ role: "Support", objetDeRole: null }) }),
  ],
  ...overrides,
});

const ligne = (prenom: string) => screen.getByRole("listitem", { name: prenom });

function ouvrirApp(game = recap(), routes: Record<string, object | Response> = { "GET /catalogue": catalogue }) {
  mockApi({ "GET /auth/me": user(), "GET /games/42": game, ...routes });
  renderApp("/games/42");
}

describe("Page d'une game : liens de la Série", () => {
  const liens = {
    "GET /series/11/liens": {
      seriesId: 11,
      lienCapitaineA: "secret-a",
      lienCapitaineB: "secret-b",
      lienSpectateur: "secret-spectateur",
      dmA: { etat: "envoye", capitaine: "Alice" },
      dmB: { etat: "envoye", capitaine: "Bob" },
      capitaineARejointLe: null,
      capitaineBRejointLe: null,
      capitaineAPretLe: null,
      capitaineBPretLe: null,
    },
  };
  const enCours = recap({ seriesId: 11, status: "pending", winner: null, completedAt: null, seriesOutcome: "EnCours" });

  it("les donne tant que la game est en cours", async () => {
    ouvrirApp(enCours, liens);

    const region = await screen.findByRole("region", { name: "Liens de la série" });
    expect(await within(region).findByLabelText("Lien capitaine de l'Équipe A")).toHaveValue(`${window.location.origin}/draft/capitaine/secret-a`);
    expect(within(region).getByLabelText("Lien spectateur")).toHaveValue(`${window.location.origin}/draft/spectateur/secret-spectateur`);
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByText("Défaite")).not.toBeInTheDocument();
  });

  it.each([
    ["une fois la game terminée", recap({ seriesId: 11 }), {}],
    ["sans connexion", enCours, { "GET /auth/me": problem(401), "GET /instance": { nom: "Shameless", sitePublic: true } }],
  ])("ne les montre pas %s", async (_, game, routes) => {
    ouvrirApp(game, { ...liens, ...routes });

    await screen.findByRole("region", { name: "En-tête de la game" });
    expect(screen.queryByRole("region", { name: "Liens de la série" })).not.toBeInTheDocument();
  });
});

describe("Page d'une game : onglets", () => {
  it("propose Scores, Face à face, Performance, Courbes, Détails, Runes, Replay 3D et Heatmap, Scores d'abord, chacun avec une icône", async () => {
    ouvrirApp();

    const general = await screen.findByRole("tab", { name: "Scores" });
    expect(general).toHaveAttribute("data-state", "active");
    const noms = ["Scores", "Face à face", "Performance", "Courbes", "Détails", "Runes", "Replay 3D", "Heatmap"];
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(noms);
    for (const onglet of screen.getAllByRole("tab")) {
      expect(onglet.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    }
    expect(screen.queryByRole("tab", { name: "Cibles" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Résumé" })).not.toBeInTheDocument();
  });

  it("signale l'onglet actif aux lecteurs d'écran", async () => {
    ouvrirApp();

    expect(await screen.findByRole("tab", { name: "Scores" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: "Runes" }));
    expect(screen.getByRole("tab", { name: "Runes" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Scores" })).toHaveAttribute("aria-selected", "false");
  });

  it("garde la barre d'onglets collante en haut de la page", async () => {
    ouvrirApp();

    await screen.findByRole("tab", { name: "Scores" });
    expect(screen.getByRole("tablist")).toHaveClass("sticky");
  });
});

describe("Bans de la game", () => {
  const draft = (terminee: boolean) => ({
    terminee,
    actions: [
      { numero: 1, action: "ban", side: "blue", equipe: "B", championId: "Zed" },
      { numero: 2, action: "ban", side: "red", equipe: "A", championId: "Yasuo" },
      { numero: 7, action: "pick", side: "blue", equipe: "B", championId: "Darius" },
    ],
  });

  const champions = [{ id: "Zed", key: "238", name: "Zed", imageUrl: "https://dd/zed.png", voies: [] }];

  it.each([
    ["dans les scores", recap()],
    ["sur une game saisie à la main", recap({ teamA: recap().teamA.map((p) => ({ ...p, stats: null })), teamB: recap().teamB.map((p) => ({ ...p, stats: null })), riotMatchId: null, match: null })],
  ])("montre les bans de chaque équipe %s, sans les picks", async (_, game) => {
    ouvrirApp(game, { "GET /games/42/draft-champions": draft(true), "GET /champions": champions });

    const bansB = await screen.findByRole("list", { name: "Bans de l'équipe B" });
    expect(await within(bansB).findByRole("img", { name: "Zed banni" })).toHaveAttribute("src", "https://dd/zed.png");
    expect(within(bansB).getAllByRole("listitem")).toHaveLength(1);
    expect(within(screen.getByRole("list", { name: "Bans de l'équipe A" })).getByRole("img", { name: "Yasuo banni" })).toBeInTheDocument();
  });

  it.each([["sans draft", {}], ["tant que la draft n'est pas finie", { "GET /games/42/draft-champions": draft(false) }]])("n'affiche rien %s", async (_, routes) => {
    ouvrirApp(recap(), routes);

    await screen.findByRole("tab", { name: "Scores" });
    expect(screen.queryByRole("list", { name: /^Bans/ })).not.toBeInTheDocument();
  });
});

const votes = (dofd: number[]): Schemas["ResultatsDesVotes"] => ({
  gameId: 42,
  statut: "Clos",
  ouvertureLe: null,
  fermetureLe: null,
  votants: 5,
  dofd: { gagnants: dofd, decompte: [] },
  bulletins: [],
  anonymes: 0,
});

describe("Onglet Général", () => {
  it("met le rôle à gauche en icône avec son nom, dans l'ordre Top, Jungle, Mid, ADC, Support", async () => {
    const base = recap();
    ouvrirApp(
      recap({
        teamB: [
          ...base.teamB,
          participant(5, "Eve", { details: details({ role: "Adc" }), stats: stats({ position: "Adc" }) }),
        ].map((j) => (j.prenom === "Dan" ? { ...j, stats: stats({ position: "Support" }) } : j)),
      }),
    );

    const bleue = await screen.findByRole("list", { name: "Équipe B · Blue side" });
    const roles = within(bleue)
      .getAllByRole("listitem", { name: /Bob|Dan|Eve/ })
      .map((l) => within(l).getAllByRole("img", { name: /^(Top|Jungle|Mid|ADC|Support)$/ })[0]!.getAttribute("alt"));
    expect(roles).toEqual(["Top", "ADC", "Support"]);
  });

  it("ne mène à la fiche du joueur que par son nom, lien vers elle", async () => {
    mockApi({ "GET /auth/me": user(), "GET /games/42": recap(), "GET /catalogue": catalogue });
    const { router } = renderApp("/games/42");

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    expect(within(ligne("Alice")).getByRole("link", { name: "Alice" })).toHaveAttribute("href", "/joueurs/1");
    await userEvent.click(within(ligne("Alice")).getByRole("link", { name: "Alice" }));
    expect(router.state.location.pathname).toBe("/joueurs/1");
  });

  it("montre place, niveau, rang, K/D/A, participation aux kills et CS/min", async () => {
    ouvrirApp();

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    const alice = ligne("Alice");
    expect(within(alice).getByText("4e")).toBeInTheDocument();
    expect(within(ligne("Bob")).getByText("1er")).toBeInTheDocument();
    expect(within(alice).getByText("16")).toBeInTheDocument();
    expect(alice).toHaveTextContent("Gold II");
    expect(alice).toHaveTextContent("7/2/9");
    expect(alice).toHaveTextContent("80 %"); // la KP compte les assists, pas la seule part des kills
    expect(alice).toHaveTextContent("7,5");
    expect(within(alice).getByRole("img", { name: "Note 80 sur 100" })).toBeInTheDocument();
    expect(alice).toHaveTextContent("21,0 k");
    expect(alice).toHaveTextContent("700 /min");
  });

  it("montre la vision du Support à la place du CS/min", async () => {
    const base = recap();
    ouvrirApp(
      recap({
        teamB: [
          base.teamB[0]!,
          participant(4, "Dan", {
            championId: "Leona",
            stats: stats({ position: "Support", visionScore: 63 }),
            details: details({ role: "Support", objetDeRole: null }),
          }),
        ],
      }),
    );

    await screen.findByRole("list", { name: "Équipe B · Blue side" });
    const dan = ligne("Dan");
    expect(dan).toHaveTextContent("63");
    expect(dan).toHaveTextContent("vision");
    expect(dan).not.toHaveTextContent("7,5");
    expect(ligne("Bob")).toHaveTextContent("CS/min");
    expect(ligne("Bob")).not.toHaveTextContent("vision");
  });

  it("montre sorts, runes, six objets et babiole avec leurs icônes, les emplacements vides restant neutres", async () => {
    ouvrirApp();

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    const alice = within(ligne("Alice"));
    expect(await alice.findByRole("img", { name: "Flash" })).toHaveAttribute("src", "https://dd/flash.png");
    expect(alice.getByRole("img", { name: "Embrasement" })).toBeInTheDocument();
    expect(alice.getByRole("img", { name: "Électrocution" })).toHaveAttribute("src", "https://dd/electrocute.png");
    expect(alice.getByRole("img", { name: "Inspiration" })).toHaveAttribute("src", "https://dd/inspiration.png");
    const objets = within(alice.getByRole("list", { name: "Objets" }));
    expect(objets.getByRole("img", { name: "Bottes de berserker" })).toHaveAttribute("src", "https://dd/3006.png");
    expect(objets.getAllByRole("listitem")).toHaveLength(7);
  });

  it("montre l'objet de rôle sans texte, son état se lisant à l'icône", async () => {
    ouvrirApp();

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    const fini = within(ligne("Alice")).getByRole("group", { name: "Objet de rôle terminé" });
    expect(await within(fini).findByRole("img", { name: "Quête du rôle terminée" })).toBeInTheDocument();
    const encours = within(ligne("Chloé")).getByRole("group", { name: "Objet de rôle en cours" });
    expect(encours).toBeInTheDocument();
    expect(within(ligne("Dan")).queryByRole("group", { name: /Objet de rôle/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Quête/)).not.toBeInTheDocument();
  });

  it("montre MVP et ACE d'après les badges, LA GROSSE MERDE d'après les votes clos", async () => {
    ouvrirApp(recap(), { "GET /catalogue": catalogue, "GET /games/42/votes": votes([1]) });

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    expect(await within(ligne("Alice")).findByText("LA GROSSE MERDE")).toBeInTheDocument();
    expect(within(ligne("Alice")).getByText("ACE")).toBeInTheDocument();
    expect(within(ligne("Bob")).getByText("MVP")).toBeInTheDocument();
    expect(within(ligne("Dan")).queryByText("LA GROSSE MERDE")).not.toBeInTheDocument();
    expect(within(ligne("Dan")).queryByText("MVP")).not.toBeInTheDocument();
    expect(within(ligne("Dan")).queryByText("ACE")).not.toBeInTheDocument();
  });

  it("met les objectifs de chaque équipe en icônes dans son en-tête", async () => {
    ouvrirApp();

    const bleue = (await screen.findByRole("list", { name: "Équipe B · Blue side" })).closest("section")!;
    const compteur = (nom: string) => within(bleue).getByRole("img", { name: nom }).parentElement;
    expect(compteur("Dragon")).toHaveTextContent("3");
    expect(compteur("Tourelle")).toHaveTextContent("9");
    expect(compteur("Baron")).toHaveTextContent("1");
    expect(compteur("Héraut")).toHaveTextContent("2");
    expect(compteur("Larve du Néant")).toHaveTextContent("4");
    expect(compteur("Inhibiteur")).toHaveTextContent("1");
    const rouge = screen.getByRole("list", { name: "Équipe A · Red side" }).closest("section")!;
    expect(within(rouge).getByRole("img", { name: "Dragon" }).parentElement).toHaveTextContent("1");
  });

  it("allume la barre de dégâts du meilleur de la game seulement", async () => {
    const base = recap();
    ouvrirApp(
      recap({
        teamB: [participant(2, "Bob", { championId: "Darius", stats: stats({ damageToChampions: 40000, position: "Top" }), details: details({ role: "Top" }) }), base.teamB[1]!],
      }),
    );

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    expect(within(ligne("Bob")).getByRole("progressbar", { hidden: true })).toHaveAttribute("data-meilleur", "true");
    expect(within(ligne("Alice")).getByRole("progressbar", { hidden: true })).toHaveAttribute("data-meilleur", "false");
  });

  it("affiche des emplacements neutres sans erreur quand le catalogue répond 503 ou ignore un id", async () => {
    ouvrirApp(recap(), { "GET /catalogue": problem(503) });

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    expect((await within(ligne("Alice")).findAllByRole("img", { name: "Inconnu" })).length).toBeGreaterThan(0);
    expect(screen.queryByText(/erreur|indisponible|503|unavailable/i)).not.toBeInTheDocument();
  });
});

describe("Page d'une game : cas limites", () => {
  it("n'affiche aucune erreur pour une game saisie à la main", async () => {
    const base = recap();
    ouvrirApp(
      recap({
        riotMatchId: null,
        match: null,
        teamAObjectifs: null,
        teamBObjectifs: null,
        teamA: [participant(1, "Alice", { stats: null, performance: null, details: null })],
        teamB: [participant(2, "Bob", { stats: null, performance: null, details: null })],
        winner: base.winner,
      }),
    );

    expect(await screen.findByText(/Résultat saisi à la main/)).toBeInTheDocument();
    expect(screen.queryByText(/erreur|indisponible|503|unavailable/i)).not.toBeInTheDocument();
    for (const onglet of ["Détails", "Runes"]) {
      await userEvent.click(screen.getByRole("tab", { name: onglet }));
      expect(screen.getByText(/Résultat saisi à la main/)).toBeInTheDocument();
    }
  });

  it("supporte une game avec Rapport mais sans détails (données d'avant l'enrichissement)", async () => {
    ouvrirApp(
      recap({
        teamAObjectifs: null,
        teamBObjectifs: null,
        teamA: [participant(1, "Alice", { details: null })],
        teamB: [participant(2, "Bob", { details: null })],
      }),
    );

    await screen.findByRole("list", { name: "Équipe A · Red side" });
    expect(within(ligne("Alice")).getByRole("img", { name: "Mid" })).toBeInTheDocument();
    expect(ligne("Alice")).toHaveTextContent("7/2/9");
    expect(screen.queryByText(/erreur|indisponible|503|unavailable/i)).not.toBeInTheDocument();
  });
});

describe("Onglet Face à face", () => {
  it("montre un rôle à la fois, le vainqueur de chaque mesure, et passe d'un rôle à l'autre", async () => {
    const note = (n: number) => ({ note: n, role: "Mid" as const, sourceDuRole: "Partie" as const, categories: [], adversaire: null, noteOrigine: null });
    ouvrirApp(
      recap({
        teamA: [
          participant(1, "Alice", { stats: stats({ position: "Mid", goldEarned: 9000 }), performance: note(90) }),
          participant(3, "Chloé", { stats: stats({ position: "Adc" }) }),
        ],
        teamB: [
          participant(2, "Bob", { stats: stats({ position: "Mid", goldEarned: 12000, damageToChampions: 8000, minionsKilled: 100 }), performance: note(40) }),
          participant(4, "Dan", { stats: stats({ position: "Adc" }) }),
        ],
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Face à face" }));

    const mid = within(screen.getByRole("region", { name: "Alice contre Bob" }));
    expect(mid.getByLabelText("Mesures gagnées : 2 contre 1")).toBeInTheDocument();
    expect(mid.getByRole("group", { name: "Or" }).querySelector("[data-gagne]")).toHaveTextContent("12,0 k");
    expect(mid.getByRole("group", { name: "Dégâts" }).querySelector("[data-gagne]")).toHaveTextContent("21,0 k");
    // À égalité, personne ne gagne la mesure.
    expect(mid.getByRole("group", { name: "K/D/A" }).querySelector("[data-gagne]")).toBeNull();
    expect(mid.getByRole("link", { name: "Bob" }).closest("[data-perdu]")).not.toBeNull();
    expect(mid.getByRole("link", { name: "Alice" }).closest("[data-perdu]")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "ADC : Chloé contre Dan" }));
    expect(screen.getByRole("region", { name: "Chloé contre Dan" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Alice contre Bob" })).not.toBeInTheDocument();
  });

  it("ouvre la fenêtre du score au clic sur la note d'un duelliste", async () => {
    const note = {
      note: 90,
      role: "Mid" as const,
      sourceDuRole: "Partie" as const,
      categories: [{ categorie: "Global" as const, lettre: "S+" as const, points: 50, lignes: [{ stat: "Kills" as const, valeur: 12, points: 8 }] }],
      adversaire: null,
      noteOrigine: null,
    };
    ouvrirApp(
      recap({
        teamA: [participant(1, "Alice", { stats: stats({ position: "Mid" }), performance: note })],
        teamB: [participant(2, "Bob", { stats: stats({ position: "Mid" }) })],
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Face à face" }));

    await userEvent.click(within(screen.getByRole("region", { name: "Alice contre Bob" })).getByRole("button", { name: /Le détail de la note de Alice/ }));

    const fenetre = await screen.findByRole("dialog", { name: "Le score de Alice" });
    expect(within(fenetre).getByRole("tab", { name: /Global/ })).toHaveTextContent("S+");
    expect(within(fenetre).getByRole("row", { name: /Kills/ })).toHaveTextContent("+8,0");
  });
});

describe("Onglet Détails", () => {
  it("couronne la meilleure valeur de la game, pas les autres", async () => {
    ouvrirApp(
      recap({
        teamA: [participant(1, "Alice", { stats: stats({ wardsPlaced: 30, wardsKilled: 1 }) })],
        teamB: [participant(2, "Bob", { stats: stats({ wardsPlaced: 11, wardsKilled: 4 }) })],
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Joueur" })).getByRole("button", { name: "Alice" }));

    const vision = within(screen.getByRole("group", { name: "Détails de Alice" })).getByRole("group", { name: "Vision" });
    const valeur = (nom: string) => within(vision).getByText(nom).nextElementSibling as HTMLElement;
    expect(within(valeur("Balises posées")).getByRole("img", { name: "Meilleur de la game" })).toBeInTheDocument();
    expect(within(valeur("Balises détruites")).queryByRole("img")).not.toBeInTheDocument();
  });

  it("détaille le joueur choisi parmi les joueurs de la game", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));

    const selecteur = screen.getByRole("group", { name: "Joueur" });
    expect(within(selecteur).getAllByRole("button")).toHaveLength(4);

    // Le premier joueur de la liste (côté bleu d'abord) est choisi d'office ; on passe sur Alice.
    expect(screen.getByRole("group", { name: "Détails de Bob" })).toBeInTheDocument();
    await userEvent.click(within(selecteur).getByRole("button", { name: "Alice" }));
    const alice = screen.getByRole("group", { name: "Détails de Alice" });
    expect(alice).toHaveTextContent(/Balises posées\s*11/);
    expect(alice).toHaveTextContent(/Balises détruites\s*4/);
    expect(alice).toHaveTextContent(/Balises de contrôle\s*3/);
    expect(alice).toHaveTextContent(/CS par minute\s*7,5/);
    expect(alice).toHaveTextContent(/Or par minute\s*420/);
    expect(alice).toHaveTextContent(/Dégâts par minute\s*700/);
    expect(alice).toHaveTextContent(/Vision par minute\s*1,2/);
    expect(alice).toHaveTextContent(/Dégâts physiques\s*15,0 k/);
    expect(alice).toHaveTextContent(/Dégâts magiques\s*5,0 k/);
    expect(alice).toHaveTextContent(/Dégâts bruts\s*1,0 k/);

    await userEvent.click(within(selecteur).getByRole("button", { name: "Bob" }));
    expect(screen.getByRole("group", { name: "Détails de Bob" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Détails de Alice" })).not.toBeInTheDocument();
  });

  it("montre les sorts lancés avec leurs icônes de capacité et d'invocateur, et leur nombre", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Joueur" })).getByRole("button", { name: "Alice" }));

    const sorts = within(screen.getByRole("group", { name: "Détails de Alice" })).getByRole("group", { name: "Sorts lancés" });
    expect(await within(sorts).findByRole("img", { name: "Q : Orbe" })).toHaveAttribute("src", "https://dd/ahri-q.png");
    for (const nom of ["W : Feu de renard", "E : Charme", "R : Assaut", "Flash", "Embrasement"]) {
      expect(within(sorts).getByRole("img", { name: nom })).toBeInTheDocument();
    }
    for (const [touche, valeur] of [["Q", "118"], ["W", "87"], ["E", "142"], ["R", "9"], ["D", "3"], ["F", "2"]]) {
      expect(sorts).toHaveTextContent(new RegExp(`${touche}\\s*${valeur}(?!\\d)`));
    }
  });

  it("montre les pings non nuls en icônes avec leur nombre, et masque les pings nuls", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Joueur" })).getByRole("button", { name: "Alice" }));

    const pings = within(screen.getByRole("group", { name: "Détails de Alice" })).getByRole("group", { name: "Pings" });
    for (const [nom, nb] of [["En route", "14"], ["À l'aide", "10"], ["Commande", "7"], ["Ennemi disparu", "1"]]) {
      const icone = within(pings).getByRole("img", { name: nom });
      expect(icone.parentElement).toHaveTextContent(new RegExp(`^${nb}$`));
    }
    expect(within(pings).queryByRole("img", { name: "Danger" })).not.toBeInTheDocument();
    expect(within(pings).queryByRole("img", { name: "Retraite" })).not.toBeInTheDocument();
    expect(within(pings).getAllByRole("img")).toHaveLength(4);
  });

  it("montre un emplacement neutre pour un sort d'invocateur inconnu, sans erreur", async () => {
    ouvrirApp(
      recap({
        teamA: [participant(1, "Alice", { championId: "Ahri", details: details({ spell1Id: 999 }) })],
        teamB: [participant(2, "Bob", { championId: "Darius" })],
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Joueur" })).getByRole("button", { name: "Alice" }));

    const sorts = within(screen.getByRole("group", { name: "Détails de Alice" })).getByRole("group", { name: "Sorts lancés" });
    expect(await within(sorts).findAllByRole("img", { name: "Inconnu" })).toHaveLength(1);
    expect(screen.queryByText(/erreur|indisponible|503|unavailable/i)).not.toBeInTheDocument();
  });

  it("n'affiche ni sorts lancés ni pings pour un joueur dont le Rapport n'en porte pas", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Joueur" })).getByRole("button", { name: "Chloé" }));

    const chloe = screen.getByRole("group", { name: "Détails de Chloé" });
    expect(within(chloe).queryByRole("group", { name: "Sorts lancés" })).not.toBeInTheDocument();
    expect(within(chloe).queryByRole("group", { name: "Pings" })).not.toBeInTheDocument();
    expect(chloe).toHaveTextContent(/Balises posées/);
  });

  it("n'affiche ni ordre d'achat, ni ordre des compétences, ni phase de lane", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));

    expect(screen.queryByText(/ordre d'achat/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/ordre des compétences/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/phase de lane/i)).not.toBeInTheDocument();
  });

  it("garde la comparaison des équipes sur les dégâts, les objectifs et la vision", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Détails" }));

    expect(screen.getByRole("group", { name: "Dégâts infligés" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Objectifs" }));
    expect(screen.getByRole("group", { name: "Tours" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Vision" }));
    expect(screen.getByRole("group", { name: "Score de vision" })).toBeInTheDocument();
  });
});

describe("Onglet Runes", () => {
  it("montre pour chaque joueur la clé de voûte, les runes de l'arbre principal et de l'arbre secondaire", async () => {
    ouvrirApp(
      recap({
        teamA: [
          participant(1, "Alice", {
            championId: "Ahri",
            details: details({ perks: [8112, 8126, 8126, 8126, 8126, 8112] }),
          }),
        ],
        teamB: [participant(2, "Bob", { championId: "Darius" })],
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Runes" }));

    const alice = screen.getByRole("group", { name: "Runes de Alice" });
    const cle = await within(alice).findByRole("group", { name: "Clé de voûte" });
    expect(within(cle).getByRole("img", { name: "Électrocution" })).toHaveAttribute("src", "https://dd/electrocute.png");
    const principal = within(alice).getByRole("group", { name: "Arbre principal" });
    expect(within(principal).getByRole("img", { name: "Domination" })).toBeInTheDocument();
    expect(within(principal).getAllByRole("img", { name: "Coup bas" })).toHaveLength(3);
    const secondaire = within(alice).getByRole("group", { name: "Arbre secondaire" });
    expect(within(secondaire).getByRole("img", { name: "Inspiration" })).toBeInTheDocument();
    expect(within(secondaire).getAllByRole("img", { name: /Coup bas|Électrocution/ })).toHaveLength(2);
  });

  it("montre les dix joueurs, leur nom lié à leur fiche", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Runes" }));

    for (const [prenom, id] of [["Alice", 1], ["Chloé", 3], ["Bob", 2], ["Dan", 4]] as const) {
      const groupe = await screen.findByRole("group", { name: `Runes de ${prenom}` });
      expect(within(groupe).getByRole("link", { name: prenom })).toHaveAttribute("href", `/joueurs/${id}`);
    }
  });

  it("montre un emplacement neutre pour une rune inconnue", async () => {
    ouvrirApp();
    await userEvent.click(await screen.findByRole("tab", { name: "Runes" }));

    const chloe = await screen.findByRole("group", { name: "Runes de Chloé" });
    expect(within(chloe).getAllByRole("img", { name: "Inconnu" }).length).toBeGreaterThan(0);
  });

  it("montre des emplacements neutres quand le catalogue répond 503", async () => {
    ouvrirApp(recap(), { "GET /catalogue": problem(503) });
    await userEvent.click(await screen.findByRole("tab", { name: "Runes" }));

    const alice = await screen.findByRole("group", { name: "Runes de Alice" });
    expect(within(alice).getAllByRole("img", { name: "Inconnu" }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/erreur|indisponible|503|unavailable/i)).not.toBeInTheDocument();
  });
});

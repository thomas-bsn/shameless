import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockApi, problem } from "@/test/api";
import { appelA, base, corps, equipe, NOMS_A, NOMS_B, onglet, ouvrir, participant, recap } from "@/test/modifier-game";

/** Alice a une correction : Companion 3 assistances, valeur affichée 7. */
const aliceCorrigee = () =>
  participant(1, "Alice", {
    champsCorriges: ["assists"],
    statsOrigine: { ...participant(1, "Alice").stats!, assists: 3 },
  });

const partieCorrigee = () => recap({ teamA: [aliceCorrigee(), ...equipe(2, NOMS_A.slice(1))], teamB: equipe(11, NOMS_B) });

const ouvrirLesStats = async (routes: Record<string, unknown> = {}) => {
  const fetchMock = mockApi({ ...base(), "GET /games/42": partieCorrigee(), ...routes } as ReturnType<typeof base>);
  const dialogue = await ouvrir();
  await onglet(dialogue, "Stats");
  return { fetchMock, dialogue };
};

const section = (dialogue: HTMLElement, nom: string) =>
  userEvent.click(within(within(dialogue).getByRole("navigation", { name: "Sections" })).getByRole("button", { name: new RegExp(`^${nom}`) }));
const saisir = async (dialogue: HTMLElement, nom: string, valeur: string) => {
  const champ = within(dialogue).getByLabelText(nom);
  await userEvent.clear(champ);
  if (valeur) await userEvent.type(champ, valeur);
  return champ;
};
const enregistrer = (dialogue: HTMLElement) => within(dialogue).getByRole("button", { name: "Enregistrer les stats" });
const choisir = async (dialogue: HTMLElement, champ: RegExp, choix: string) => {
  await userEvent.click(within(dialogue).getByRole("button", { name: champ }));
  await userEvent.click(await screen.findByRole("button", { name: choix }));
};

describe("Fenêtre Modifier la game : onglet Stats, le tableau", () => {
  it("montre les dix joueurs côte à côte, la valeur du Companion et les cases corrigées", async () => {
    const { dialogue } = await ouvrirLesStats();

    for (const prenom of [...NOMS_A, ...NOMS_B]) expect(within(dialogue).getByLabelText(`Kills de ${prenom}`)).toBeInTheDocument();
    const assistances = within(dialogue).getByLabelText("Assistances de Alice");
    expect(assistances).toHaveValue("7");
    expect(assistances.closest("[data-champ]")).toHaveAttribute("data-modifie", "true");
    expect(within(dialogue).getByRole("button", { name: "Rétablir Assistances de Alice" })).toHaveAttribute("title", "Companion : 3");
    expect(within(dialogue).getByLabelText("Kills de Alice").closest("[data-champ]")).toHaveAttribute("data-modifie", "false");
    expect(within(dialogue).getByText("1 valeur corrigée sur cette game")).toBeInTheDocument();
  });

  it("propose toutes les sections", async () => {
    const { dialogue } = await ouvrirLesStats();
    const sections = within(within(dialogue).getByRole("navigation", { name: "Sections" })).getAllByRole("button");
    expect(sections.map((b) => b.textContent!.replace(/\d+$/, ""))).toEqual([
      "Identité",
      "Combat",
      "Farm et or",
      "Dégâts",
      "Vision",
      "Objectifs",
      "Objets",
      "Runes",
      "Note",
    ]);
  });

  it("range chaque équipe Top, Jungle, Mid, ADC, Support quel que soit l'ordre reçu", async () => {
    const poste = (id: number, prenom: string, position: "Top" | "Jungle" | "Mid" | "Adc" | "Support") =>
      participant(id, prenom, { stats: { ...participant(id, prenom).stats!, position } });
    const desordre = [poste(1, "Alice", "Top"), poste(2, "Bob", "Jungle"), poste(3, "Chloé", "Support"), poste(4, "David", "Mid"), poste(5, "Emma", "Adc")];
    const { dialogue } = await ouvrirLesStats({ "GET /games/42": recap({ teamA: desordre }) });

    const noms = within(dialogue).getAllByLabelText(/^Kills de /).slice(0, 5).map((c) => c.getAttribute("aria-label"));
    expect(noms).toEqual(["Kills de Alice", "Kills de Bob", "Kills de David", "Kills de Emma", "Kills de Chloé"]);
  });

  it("descend au joueur suivant avec Entrée, dans la même colonne", async () => {
    const { dialogue } = await ouvrirLesStats();

    await userEvent.click(within(dialogue).getByLabelText("Kills de Alice"));
    await userEvent.keyboard("{Enter}");
    expect(within(dialogue).getByLabelText("Kills de Bob")).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(within(dialogue).getByLabelText("Kills de Alice")).toHaveFocus();
  });

  it("cherche une stat par son nom", async () => {
    const { dialogue } = await ouvrirLesStats();
    const recherche = within(dialogue).getByRole("searchbox", { name: "Chercher une stat" });

    await userEvent.type(recherche, "vision");
    expect(within(dialogue).getByLabelText("Score de vision de Alice")).toBeInTheDocument();
    expect(within(dialogue).queryByLabelText("Kills de Alice")).not.toBeInTheDocument();

    await userEvent.clear(recherche);
    await userEvent.type(recherche, "zzz");
    expect(within(dialogue).getByText("Aucune stat ne correspond.")).toBeInTheDocument();
  });
});

describe("Fenêtre Modifier la game : onglet Stats, corriger", () => {
  it("grise le bouton sans changement, puis n'envoie que les champs changés", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats({ "PUT /games/42/players/1/corrections": recap() });
    expect(enregistrer(dialogue)).toBeDisabled();

    const kills = await saisir(dialogue, "Kills de Alice", "12");
    expect(kills.closest("[data-champ]")).toHaveAttribute("data-modifie", "true");
    await userEvent.click(enregistrer(dialogue));

    const corpsEnvoye = JSON.parse(await corps(fetchMock, "PUT", "/games/42/players/1/corrections"));
    expect(corpsEnvoye).toMatchObject({ kills: 12, deaths: null, assists: null, champion: null });
    expect(Object.values(corpsEnvoye).filter((v) => v !== null)).toHaveLength(1);
    expect(await within(dialogue).findByText("Enregistré.")).toBeInTheDocument();
  });

  it("enregistre plusieurs joueurs d'un coup, en gardant la saisie d'une section à l'autre", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats({
      "PUT /games/42/players/1/corrections": recap(),
      "PUT /games/42/players/2/corrections": recap(),
    });

    await saisir(dialogue, "Kills de Alice", "12");
    await saisir(dialogue, "Morts de Bob", "4");
    await section(dialogue, "Note");
    await section(dialogue, "Combat");
    expect(within(dialogue).getByLabelText("Kills de Alice")).toHaveValue("12");
    await userEvent.click(enregistrer(dialogue));

    expect(JSON.parse(await corps(fetchMock, "PUT", "/games/42/players/1/corrections"))).toMatchObject({ kills: 12, deaths: null });
    expect(JSON.parse(await corps(fetchMock, "PUT", "/games/42/players/2/corrections"))).toMatchObject({ kills: null, deaths: 4 });
  });

  it("n'enregistre pas une case vidée", async () => {
    const { dialogue } = await ouvrirLesStats();

    await saisir(dialogue, "Kills de Alice", "");
    expect(within(dialogue).getByText("1 case vide à remplir")).toBeInTheDocument();
    expect(enregistrer(dialogue)).toBeDisabled();
  });

  it("affiche le refus de l'API et garde la saisie", async () => {
    const { dialogue } = await ouvrirLesStats({
      "PUT /games/42/players/1/corrections": problem(400, "Le champ « kills » va de 0 à 1000000.", "Invalide"),
    });

    await saisir(dialogue, "Kills de Alice", "12");
    await userEvent.click(enregistrer(dialogue));

    expect(await within(dialogue).findByRole("alert")).toHaveTextContent("va de 0 à 1000000");
    expect(within(dialogue).getByLabelText("Kills de Alice")).toHaveValue("12");
  });

  it("demande avant de fermer avec des stats non enregistrées", async () => {
    const { dialogue } = await ouvrirLesStats();

    await saisir(dialogue, "Kills de Alice", "12");
    await userEvent.click(within(dialogue).getAllByRole("button", { name: "Fermer" })[0]!);

    expect(await screen.findByRole("dialog", { name: "Quitter sans enregistrer ?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(within(dialogue).getByLabelText("Kills de Alice")).toHaveValue("12");
  });

  it("corrige la note et le champion", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats({
      "GET /champions": [{ id: "Zed", key: "238", name: "Zed", imageUrl: "https://ddragon.test/champion/Zed.png", voies: ["Mid"] }],
      "PUT /games/42/players/1/corrections": recap(),
    });

    await section(dialogue, "Note");
    await saisir(dialogue, "Note de Alice", "88");
    await section(dialogue, "Identité");
    await choisir(dialogue, /^Champion de Alice/, "Zed");
    await userEvent.click(enregistrer(dialogue));

    expect(JSON.parse(await corps(fetchMock, "PUT", "/games/42/players/1/corrections"))).toMatchObject({ note: 88, champion: "Zed", kills: null });
  });
});

describe("Fenêtre Modifier la game : onglet Stats, revenir au Companion", () => {
  it("rétablit un champ corrigé en annulant sa correction", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats({ "DELETE /games/42/players/1/corrections/assists": recap() });

    await userEvent.click(within(dialogue).getByRole("button", { name: "Rétablir Assistances de Alice" }));

    await corps(fetchMock, "DELETE", "/games/42/players/1/corrections/assists");
  });

  it("rétablit un champ changé mais pas enregistré sans appeler l'API", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats();
    const kills = await saisir(dialogue, "Kills de Alice", "12");

    await userEvent.click(within(dialogue).getByRole("button", { name: "Rétablir Kills de Alice" }));

    expect(kills).toHaveValue("5");
    expect(fetchMock.mock.calls.some(([r]) => r.method === "DELETE")).toBe(false);
  });

  it("remet toute la game comme le Companion, après confirmation", async () => {
    const aliceDeuxCorrections = participant(1, "Alice", {
      champsCorriges: ["assists", "kills"],
      statsOrigine: { ...participant(1, "Alice").stats!, assists: 3, kills: 1 },
    });
    const { dialogue, fetchMock } = await ouvrirLesStats({
      "GET /games/42": recap({ teamA: [aliceDeuxCorrections, ...equipe(2, NOMS_A.slice(1))] }),
      "DELETE /games/42/players/1/corrections/assists": recap(),
      "DELETE /games/42/players/1/corrections/kills": recap(),
    });

    await userEvent.click(within(dialogue).getByRole("button", { name: "Tout remettre comme le Companion" }));
    expect(fetchMock.mock.calls.some(([r]) => r.method === "DELETE")).toBe(false);
    await userEvent.click(await screen.findByRole("button", { name: "Tout remettre" }));

    await corps(fetchMock, "DELETE", "/games/42/players/1/corrections/assists");
    await corps(fetchMock, "DELETE", "/games/42/players/1/corrections/kills");
    expect(appelA(fetchMock, "PUT", "/games/42/players/1/corrections")).toBeUndefined();
  });
});

describe("Fenêtre Modifier la game : onglet Stats, objets, sorts et runes", () => {
  it("choisit les objets et les runes par leur nom, avec leur icône", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats({ "PUT /games/42/players/1/corrections": recap() });

    await section(dialogue, "Objets");
    const objet1 = await within(dialogue).findByRole("button", { name: "Objet 1 de Alice : Coiffe de Rabadon" });
    expect(objet1.querySelector("img")).toHaveAttribute("src", "https://ddragon.test/item/3089.png");
    await choisir(dialogue, /^Objet 2 de Alice/, "Sablier de Zhonya");

    await section(dialogue, "Runes");
    expect(within(dialogue).getByRole("button", { name: "Rune 1 de Alice : Électrocution" })).toBeInTheDocument();
    expect(within(dialogue).getByRole("button", { name: /^Arbre principal de Alice/ })).toBeInTheDocument();
    expect(within(dialogue).getAllByRole("button", { name: /^Rune \d de Alice/ })).toHaveLength(6);
    expect(within(dialogue).queryByText(/fragment/i)).not.toBeInTheDocument();
    await choisir(dialogue, /^Rune 2 de Alice/, "Transcendance");
    await userEvent.click(enregistrer(dialogue));

    expect(JSON.parse(await corps(fetchMock, "PUT", "/games/42/players/1/corrections"))).toMatchObject({ item1: 3157, perk1: 8210, item0: null, perk0: null });
  });

  it("retombe sur la saisie de l'identifiant quand le catalogue est indisponible", async () => {
    const { dialogue, fetchMock } = await ouvrirLesStats({
      "GET /catalogue": problem(503, "Le catalogue n'est pas disponible."),
      "PUT /games/42/players/1/corrections": recap(),
    });

    await section(dialogue, "Objets");
    expect(await within(dialogue).findByLabelText("Objet 1 de Alice")).toHaveValue("3089");
    await saisir(dialogue, "Objet 1 de Alice", "3157");
    await userEvent.click(enregistrer(dialogue));

    expect(JSON.parse(await corps(fetchMock, "PUT", "/games/42/players/1/corrections"))).toMatchObject({ item0: 3157 });
  });
});

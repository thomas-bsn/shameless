import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { json, mockApi, problem } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

type Reglages = Schemas["ReglagesDeLInstance"];

const borne = (valeur: number, min: number, max: number, repli = valeur) => ({ valeur, repli, personnalise: valeur !== repli, min, max });
const reglages = (overrides: Partial<Reglages> = {}): Reglages => ({
  cleRiot: { enPlace: false, source: "Aucune", variableDisponible: false },
  actualisationActive: { valeur: true, repli: true, personnalise: false },
  actualisationHeures: borne(24, 1, 168),
  fermetureSoireeMinutes: borne(180, 30, 1440),
  dureeDuVoteMinutes: borne(10, 1, 120),
  tailleMaxClipMo: borne(500, 1, 2048),
  fuseauHoraire: { valeur: "Europe/Paris", repli: "Europe/Paris", personnalise: false },
  sitePublic: { valeur: true, repli: true, personnalise: false },
  fondEnClips: { valeur: true, repli: true, personnalise: false },
  theme: { valeur: "Aucun", repli: "Aucun", personnalise: false },
  ...overrides,
});
const avecCle = reglages({ cleRiot: { enPlace: true, source: "Reglages", variableDisponible: false } });

const base = {
  "GET /auth/me": user({ isAdmin: true, role: "Superadministrateur" }),
  "GET /games/pending": [],
  "GET /series/active": { series: [] },
  "GET /administration/reglages/cle-riot/sante": { etat: "Valide" },
};

describe("Administration : onglet Réglages", () => {
  // Demandé par l'interrupteur de Radix dans un formulaire, absent de jsdom.
  beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }));

  it("teste et enregistre une clé Riot, montre qu'elle marche, sans la garder à l'écran", async () => {
    let courant = reglages();
    let recu: unknown;
    mockApi({
      ...base,
      "GET /administration/reglages": () => json(courant),
      "PUT /administration/reglages/cle-riot": async (r) => {
        recu = await r.json();
        courant = avecCle;
        return json(courant);
      },
    });
    renderApp("/administration?onglet=reglages");

    expect(await screen.findByText(/Aucune clé/)).toBeInTheDocument();
    const champ = screen.getByLabelText("Nouvelle clé Riot");
    expect(champ).toHaveAttribute("type", "password");
    await userEvent.type(champ, "RGAPI-test");
    await userEvent.click(screen.getByRole("button", { name: "Tester et enregistrer" }));

    expect(await screen.findByText("La clé marche")).toBeInTheDocument();
    expect(screen.getByText(/Enregistrée ici/)).toBeInTheDocument();
    expect(recu).toEqual({ cle: "RGAPI-test" });
    expect(screen.getByLabelText("Nouvelle clé Riot")).toHaveValue("");
  });

  it("dit pourquoi une clé n'est pas enregistrée", async () => {
    mockApi({
      ...base,
      "GET /administration/reglages": reglages(),
      "PUT /administration/reglages/cle-riot": problem(400, "Riot refuse cette clé."),
    });
    renderApp("/administration?onglet=reglages");

    await userEvent.type(await screen.findByLabelText("Nouvelle clé Riot"), "RGAPI-test");
    await userEvent.click(screen.getByRole("button", { name: "Tester et enregistrer" }));

    expect(await screen.findByText("Riot refuse cette clé.")).toBeInTheDocument();
    expect(screen.getByText(/Aucune clé/)).toBeInTheDocument();
  });

  it("retire la clé après confirmation, puis propose de reprendre celle de la variable", async () => {
    let courant = reglages({ cleRiot: { enPlace: true, source: "Reglages", variableDisponible: true } });
    const changer = (cleRiot: Reglages["cleRiot"]) => () => {
      courant = reglages({ cleRiot });
      return json(courant);
    };
    mockApi({
      ...base,
      "GET /administration/reglages": () => json(courant),
      "DELETE /administration/reglages/cle-riot": changer({ enPlace: false, source: "Aucune", variableDisponible: true }),
      "POST /administration/reglages/cle-riot/variable": changer({ enPlace: true, source: "Variable", variableDisponible: true }),
    });
    renderApp("/administration?onglet=reglages");

    await userEvent.click(await screen.findByRole("button", { name: "Retirer la clé" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Retirer la clé" }));
    expect(await screen.findByText(/Aucune clé/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reprendre la clé de la variable" }));

    expect(await screen.findByText(/Donnée par la variable d'environnement/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reprendre la clé de la variable" })).not.toBeInTheDocument();
  });

  it("n'envoie que ce qui est changé ici, et null pour revenir à la valeur par défaut", async () => {
    const recus: unknown[] = [];
    mockApi({
      ...base,
      "GET /administration/reglages": reglages({ dureeDuVoteMinutes: borne(5, 1, 120, 10) }),
      "PUT /administration/reglages": async (r) => {
        recus.push(await r.json());
        return json(reglages({ fermetureSoireeMinutes: borne(90, 30, 1440, 180) }));
      },
    });
    renderApp("/administration?onglet=reglages");

    const vote = await screen.findByLabelText("Durée du vote");
    expect(vote).toHaveValue(5);
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Durée du vote : revenir à 10 minutes" }));
    expect(vote).toHaveValue(10);
    const fermeture = screen.getByLabelText("Fermer une soirée sans game après");
    await userEvent.clear(fermeture);
    await userEvent.type(fermeture, "90");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Enregistré")).toBeInTheDocument();
    expect(recus).toEqual([
      {
        actualisationActive: null,
        actualisationHeures: null,
        fermetureSoireeMinutes: 90,
        dureeDuVoteMinutes: null,
        tailleMaxClipMo: null,
        fuseauHoraire: null,
        sitePublic: null,
        fondEnClips: null,
        theme: null,
      },
    ]);
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  });

  it("choisit un thème, un seul à la fois, et « Aucun » revient à la valeur par défaut", async () => {
    const recus: Schemas["ReglagesVoulus"][] = [];
    mockApi({
      ...base,
      "GET /administration/reglages": reglages(),
      "PUT /administration/reglages": async (r) => {
        recus.push((await r.json()) as Schemas["ReglagesVoulus"]);
        return json(reglages({ theme: { valeur: "Noel", repli: "Aucun", personnalise: true } }));
      },
    });
    renderApp("/administration?onglet=reglages");

    const themes = await screen.findByRole("group", { name: "Thème" });
    expect(within(themes).getByRole("radio", { name: "Aucun" })).toBeChecked();
    await userEvent.click(within(themes).getByRole("radio", { name: "Noël" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Enregistré")).toBeInTheDocument();
    expect(recus[0]!.theme).toBe("Noel");

    await userEvent.click(within(themes).getByRole("radio", { name: "Aucun" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await vi.waitFor(() => expect(recus[1]?.theme).toBeNull());
  });

  it("enregistre même quand une valeur par défaut est hors bornes, mais borne ce qui est saisi", async () => {
    const recus: Schemas["ReglagesVoulus"][] = [];
    mockApi({
      ...base,
      "GET /administration/reglages": reglages({ fermetureSoireeMinutes: borne(20, 30, 1440), tailleMaxClipMo: borne(4096, 1, 2048) }),
      "PUT /administration/reglages": async (r) => {
        recus.push((await r.json()) as Schemas["ReglagesVoulus"]);
        return json(reglages());
      },
    });
    renderApp("/administration?onglet=reglages");

    const vote = await screen.findByLabelText("Durée du vote");
    await userEvent.clear(vote);
    await userEvent.type(vote, "500");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(vote).toBeInvalid();
    await userEvent.clear(vote);
    await userEvent.type(vote, "5");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(recus).toHaveLength(1));
    expect(recus[0]).toMatchObject({ dureeDuVoteMinutes: 5, fermetureSoireeMinutes: null, tailleMaxClipMo: null });
  });

  it("suit les valeurs relues, garde la saisie en cours et ne renvoie pas d'anciennes valeurs", async () => {
    let courant = reglages();
    let recu: unknown;
    mockApi({
      ...base,
      "GET /administration/reglages": () => json(courant),
      "PUT /administration/reglages": async (r) => {
        recu = await r.json();
        return json(courant);
      },
    });
    const { queryClient } = renderApp("/administration?onglet=reglages");
    const vote = await screen.findByLabelText("Durée du vote");
    await userEvent.clear(vote);
    await userEvent.type(vote, "5");

    // Un autre Superadmin règle la fermeture, puis la page relit.
    courant = reglages({ fermetureSoireeMinutes: borne(90, 30, 1440, 180) });
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(screen.getByLabelText("Fermer une soirée sans game après")).toHaveValue(90));
    expect(vote).toHaveValue(5);

    // Il change aussi le fuseau, sans que cette page ait relu.
    courant = { ...courant, fuseauHoraire: { valeur: "America/Montreal", repli: "Europe/Paris", personnalise: true } };
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(recu).toMatchObject({ dureeDuVoteMinutes: 5, fermetureSoireeMinutes: 90, fuseauHoraire: "America/Montreal" }),
    );
  });

  it("passe le site en privé et remplace les clips du fond par des illustrations", async () => {
    let recu: unknown;
    mockApi({
      ...base,
      "GET /administration/reglages": reglages(),
      "PUT /administration/reglages": async (r) => {
        recu = await r.json();
        return json(reglages());
      },
    });
    renderApp("/administration?onglet=reglages");

    await userEvent.click(await screen.findByRole("switch", { name: "Site public" }));
    await userEvent.click(screen.getByRole("switch", { name: "Clips en fond de « Ce soir »" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(recu).toMatchObject({ sitePublic: false, fondEnClips: false, actualisationActive: null }));
  });

  it("laisse un Administrateur lire sans rien changer", async () => {
    mockApi({ ...base, "GET /auth/me": user({ isAdmin: true, role: "Administrateur" }), "GET /administration/reglages": avecCle });
    renderApp("/administration?onglet=reglages");

    expect(await screen.findByLabelText("Durée du vote")).toBeDisabled();
    expect(screen.getByText(/Seul un Superadmin/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Nouvelle clé Riot")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retirer la clé" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enregistrer" })).not.toBeInTheDocument();
  });
});

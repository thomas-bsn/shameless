import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { json, mockApi } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

type Etat = Schemas["EtatDeLaLiaison"];
type Detail = Schemas["DetailDeLaSante"];

const etat = (overrides: Partial<Etat> = {}): Etat => ({ source: "Aucune", url: null, lieeLe: null, codeExpireLe: null, ...overrides });
const lie = etat({ source: "Onglet", url: "https://uchuu.example", lieeLe: "2026-12-20T18:00:00Z" });

const detail = (overrides: Partial<Detail> = {}): Detail => ({
  signatureOk: true,
  discordConnecte: true,
  discordLatenceMs: 42,
  serveur: "Les Potes",
  retourOk: true,
  retourErreur: null,
  fonctions: [],
  ...overrides,
});
const sante = (d: Detail | null = detail(), reste: Partial<Schemas["SanteDuBot"]> = {}): Schemas["SanteDuBot"] => ({
  joignable: true,
  cleAcceptee: true,
  probleme: null,
  detail: d,
  ...reste,
});

const base = {
  "GET /auth/me": user({ isAdmin: true, role: "Superadministrateur" }),
  "GET /games/pending": [],
  "GET /series/active": { series: [] },
};
const appels = (api: ReturnType<typeof mockApi>, cle: string) =>
  api.mock.calls.filter(([r]) => `${r.method} ${new URL(r.url).pathname}` === cle).length;

describe("Administration : onglet Bot", () => {
  it("crée un code à copier, avec le temps restant, puis passe à « lié » tout seul après l'échange", async () => {
    let courant = etat();
    const api = mockApi({
      ...base,
      "GET /administration/bot": () => json(courant),
      "GET /administration/bot/sante": sante(),
      "POST /administration/bot/code": () => {
        const expireLe = new Date(Date.now() + 10 * 60_000).toISOString();
        courant = etat({ codeExpireLe: expireLe });
        return json({ code: "le-code-a-coller", expireLe });
      },
    });
    renderApp("/administration?onglet=bot");

    expect(await screen.findByRole("heading", { name: "Uchuu n'est pas lié" })).toBeInTheDocument();
    expect(appels(api, "GET /api/administration/bot/sante")).toBe(0);
    await userEvent.click(screen.getByRole("button", { name: "Créer un code" }));

    expect(await screen.findByRole("textbox", { name: /Code à coller dans Uchuu/ })).toHaveValue("le-code-a-coller");
    expect(screen.getByRole("button", { name: "Copier" })).toBeInTheDocument();
    expect(screen.getByText(/Encore (9 min \d+ s|10 min 0 s)/)).toBeInTheDocument();

    courant = lie;
    expect(await screen.findByRole("heading", { name: "Uchuu est lié" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Code à coller/ })).not.toBeInTheDocument();
    expect(await screen.findByText("Les Potes")).toBeInTheDocument();
  }, 10_000);

  it("montre la santé en clair, chaque fonction avec son problème, et la relit à la demande", async () => {
    let courante = sante(
      detail({
        signatureOk: false,
        retourOk: false,
        retourErreur: "HTTP 401",
        fonctions: [
          { cle: "votes", nom: "Votes", active: true, salon: "votes", ok: true, probleme: null },
          { cle: "clips", nom: "Clips", active: true, salon: null, ok: false, probleme: "Salon introuvable" },
          { cle: "recap", nom: "Récap", active: false, salon: null, ok: true, probleme: null },
        ],
      }),
    );
    mockApi({ ...base, "GET /administration/bot": lie, "GET /administration/bot/sante": () => json(courante) });
    renderApp("/administration?onglet=bot");

    const ligne = async (nom: string) => (await screen.findByText(nom, { selector: "strong" })).closest("li")!;
    expect(within(await ligne("Adresse")).getByText("OK")).toBeInTheDocument();
    expect(within(await ligne("Clé")).getByText("OK")).toBeInTheDocument();
    expect(within(await ligne("Signature")).getByText("Problème")).toBeInTheDocument();
    expect(within(await ligne("Discord")).getByText(/42 ms/)).toBeInTheDocument();
    expect(within(await ligne("Retour vers Shameless")).getByText(/HTTP 401/)).toBeInTheDocument();
    expect(within(await ligne("Votes")).getByText("#votes")).toBeInTheDocument();
    expect(within(await ligne("Clips")).getByText("Salon introuvable")).toBeInTheDocument();
    expect(within(await ligne("Récap")).getByText("Désactivée")).toBeInTheDocument();

    courante = sante(null, { joignable: false, cleAcceptee: null, probleme: "Uchuu ne répond pas." });
    await userEvent.click(screen.getByRole("button", { name: "Vérifier maintenant" }));

    expect(await screen.findByText("Uchuu ne répond pas.")).toBeInTheDocument();
    expect(within(await ligne("Adresse")).getByText("Problème")).toBeInTheDocument();
    expect(screen.queryByText("Signature")).not.toBeInTheDocument();
  });

  it("ne délie qu'après confirmation", async () => {
    let courant = lie;
    const api = mockApi({
      ...base,
      "GET /administration/bot": () => json(courant),
      "GET /administration/bot/sante": sante(),
      "DELETE /administration/bot": () => {
        courant = etat();
        return new Response(null, { status: 204 });
      },
    });
    renderApp("/administration?onglet=bot");

    expect(await screen.findByText(/Lié depuis cet onglet le 20\/12\/2026/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Délier" }));
    expect(appels(api, "DELETE /api/administration/bot")).toBe(0);
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Délier" }));

    expect(await screen.findByRole("heading", { name: "Uchuu n'est pas lié" })).toBeInTheDocument();
  });

  it("dit quand la liaison vient des variables, et ne propose alors pas de délier", async () => {
    mockApi({
      ...base,
      "GET /administration/bot": etat({ source: "Variables", url: "https://uchuu.example" }),
      "GET /administration/bot/sante": sante(),
    });
    renderApp("/administration?onglet=bot");

    expect(await screen.findByText(/variables d'environnement/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Créer un code" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Délier" })).not.toBeInTheDocument();
  });

  it("laisse un Administrateur lire l'état sans lier ni délier", async () => {
    mockApi({
      ...base,
      "GET /auth/me": user({ isAdmin: true, role: "Administrateur" }),
      "GET /administration/bot": lie,
      "GET /administration/bot/sante": sante(),
    });
    renderApp("/administration?onglet=bot");

    expect(await screen.findByText("Les Potes")).toBeInTheDocument();
    expect(screen.getByText(/Seul un Superadmin/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Créer un code" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Délier" })).not.toBeInTheDocument();
  });
});

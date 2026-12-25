import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { mockApi } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const serie = (overrides: Partial<Schemas["SeriesResponse"]> = {}): Schemas["SeriesResponse"] => ({
  seriesId: 5,
  soireeId: 1,
  format: 3,
  fearless: false,
  outcome: "EnCours",
  winningTeam: null,
  teamAWins: 0,
  teamBWins: 0,
  teamA: [],
  teamB: [],
  capitaineA: null,
  capitaineB: null,
  games: [],
  ...overrides,
});

const liens: Schemas["LiensSerieResponse"] = {
  seriesId: 5,
  lienCapitaineA: "secret-a",
  lienCapitaineB: "secret-b",
  lienSpectateur: "secret-spectateur",
  dmA: { etat: "envoye", capitaine: "Aldric" },
  dmB: { etat: "envoye", capitaine: "Mina" },
  capitaineARejointLe: "2026-10-19T18:30:00Z",
  capitaineBRejointLe: null,
  capitaineAPretLe: "2026-10-19T18:31:00Z",
  capitaineBPretLe: null,
};

const base = { "GET /games/pending": [], "GET /players": [] };

const avecSerie = (isAdmin: boolean) => ({
  ...base,
  "GET /auth/me": user({ isAdmin }),
  "GET /series/active": { series: [serie()] },
  "GET /series/5/liens": liens,
  "GET /series/5/code-companion": { seriesId: 5, code: "code-companion-1" },
});

describe("Administration : série en cours", () => {
  it("montre à l'Administrateur le code, les liens et l'état des Capitaines", async () => {
    mockApi(avecSerie(true));
    renderApp("/administration");

    for (const nom of ["Code Companion", "Lien capitaine de l'Équipe A", "Lien capitaine de l'Équipe B", "Lien spectateur"]) {
      expect(await screen.findByRole("button", { name: nom })).toBeInTheDocument();
    }
    // Des secrets : on les copie, l'écran ne les montre pas.
    expect(screen.queryByText(/secret-|code-companion-1/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("État du Capitaine de l'Équipe A")).toHaveTextContent(/rejoint à/i);
    expect(screen.getByLabelText("Prêt du Capitaine de l'Équipe A")).toHaveTextContent(/prêt à/i);
    expect(screen.getByLabelText("État du Capitaine de l'Équipe B")).toHaveTextContent(/pas encore rejoint/i);
    expect(screen.getByLabelText("Prêt du Capitaine de l'Équipe B")).toHaveTextContent(/pas encore prêt/i);
    // Lecture seule : le renouvellement reste à l'organisateur.
    expect(screen.queryByRole("button", { name: /renouveler/i })).not.toBeInTheDocument();
  });

  it("copie un lien", async () => {
    const utilisateur = userEvent.setup();
    mockApi(avecSerie(true));
    renderApp("/administration");

    await utilisateur.click(await screen.findByRole("button", { name: "Lien spectateur" }));

    expect(await screen.findByRole("button", { name: "Copié" })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/draft/spectateur/secret-spectateur`);
  });

  it("dit qu'aucune série n'est en cours", async () => {
    mockApi({ ...base, "GET /auth/me": user({ isAdmin: true }), "GET /series/active": { series: [] } });
    renderApp("/administration");

    expect(await screen.findByText(/aucune série en cours/i)).toBeInTheDocument();
  });

  it("ne demande ni code ni liens à un utilisateur non Administrateur", async () => {
    const api = mockApi(avecSerie(false));
    renderApp("/administration");

    expect(await screen.findByText(/réservée aux administrateurs/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Code Companion" })).not.toBeInTheDocument();
    expect(api.mock.calls.some(([req]) => /liens|code-companion/.test((req as Request).url))).toBe(false);
  });
});

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { mockApi } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const ligne = (rang: number, playerId: number, prenom: string, dofd: number) => ({
  rang,
  playerId,
  prenom,
  riotId: `${prenom}#EUW`,
  dofd,
  avatarUrl: null,
});

const hall: Schemas["HallDeLaHonte"] = {
  joueurs: [ligne(1, 5, "Tao", 7), ligne(2, 2, "Ana", 5), ligne(2, 1, "Zed", 5), ligne(4, 3, "Bob", 3), ligne(5, 4, "Lou", 2)],
};

describe("Joueurs, Hall de la Honte", () => {
  it("met le premier en grand puis les suivants, les ex æquo au même rang et le rang suivant sauté", async () => {
    mockApi({ "GET /auth/me": user(), "GET /hall-de-la-honte": hall });
    renderApp("/joueurs?vue=honte");

    expect(await screen.findByRole("link", { name: "Tao, premier, 7 fois LA GROSSE MERDE" })).toHaveAttribute("href", "/joueurs/5");

    const lignes = within(screen.getByRole("list", { name: "Suite du Hall de la Honte" })).getAllByRole("listitem");
    expect(lignes.map((l) => within(l).getByLabelText("Rang").textContent)).toEqual(["2", "2", "4", "5"]);
    expect(lignes[2]).toHaveTextContent("Bob");
    expect(lignes[2]).toHaveTextContent("3 fois LA GROSSE MERDE");
  });

  it("annonce un Hall vide tant que personne n'est élu", async () => {
    mockApi({ "GET /auth/me": user(), "GET /hall-de-la-honte": { joueurs: [] } });
    renderApp("/joueurs?vue=honte");

    expect(await screen.findByText("Personne n'a encore été élu")).toBeInTheDocument();
  });

  it("est atteignable par son bouton, gardé dans l'adresse", async () => {
    mockApi({ "GET /auth/me": user(), "GET /players": [], "GET /hall-de-la-honte": hall });
    const { router } = renderApp("/joueurs");

    await userEvent.click(await screen.findByRole("button", { name: "Hall de la Honte" }));
    await waitFor(() => expect(router.state.location.search).toEqual({ vue: "honte" }));
    expect(await screen.findByRole("list", { name: "Suite du Hall de la Honte" })).toBeInTheDocument();
  });

  it.each(["/hall-de-la-honte", "/classements?vue=dofd"])("redirige l'ancienne adresse %s", async (adresse) => {
    mockApi({ "GET /auth/me": user(), "GET /hall-de-la-honte": hall });
    const { router } = renderApp(adresse);

    expect(await screen.findByRole("list", { name: "Suite du Hall de la Honte" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/joueurs");
    expect(router.state.location.search).toEqual({ vue: "honte" });
  });
});

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@/api/client";
import { mockApi } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const honte = (rang: number, playerId: number, prenom: string, dofd: number) => ({ rang, playerId, prenom, riotId: `${prenom}#EUW`, dofd, avatarUrl: null });
const hontes: Schemas["HallDeLaHonte"] = { joueurs: [honte(1, 5, "Tao", 7), honte(2, 2, "Ana", 5)] };
const mvps: Schemas["HallDesMvp"] = {
  joueurs: [
    { rang: 1, playerId: 3, prenom: "Bob", mvp: 9 },
    { rang: 2, playerId: 2, prenom: "Ana", mvp: 4 },
  ],
};
const api = { "GET /auth/me": user(), "GET /players": [], "GET /hall-de-la-honte": hontes, "GET /hall-des-mvp": mvps };
const LISTE = { name: "MVP et Honte de chaque joueur" };

describe("Joueurs, MVP et Honte", () => {
  it("oppose les deux premiers, puis range chacun du plus MVP au plus honteux avec ses deux totaux", async () => {
    mockApi(api);
    renderApp("/joueurs?vue=honte");

    expect(await screen.findByRole("link", { name: "Bob, premier, 9 fois MVP" })).toHaveAttribute("href", "/joueurs/3");
    expect(screen.getByRole("link", { name: "Tao, premier, 7 fois LA GROSSE MERDE" })).toHaveAttribute("href", "/joueurs/5");
    const lignes = within(screen.getByRole("list", LISTE)).getAllByRole("listitem");
    expect(lignes).toHaveLength(3);
    ["Bob", "Ana", "Tao"].forEach((prenom, i) => expect(lignes[i]).toHaveTextContent(prenom));
    expect(lignes[1]).toHaveTextContent("4 fois MVP");
    expect(lignes[1]).toHaveTextContent("5 fois LA GROSSE MERDE");
  });

  it("annonce chaque Hall vide", async () => {
    mockApi({ ...api, "GET /hall-de-la-honte": { joueurs: [] }, "GET /hall-des-mvp": { joueurs: [] } });
    renderApp("/joueurs?vue=honte");

    expect(await screen.findByText("Pas encore de MVP")).toBeInTheDocument();
    expect(screen.getByText("Personne n'a encore été élu")).toBeInTheDocument();
  });

  it("est atteignable par son bouton, gardé dans l'adresse, et ne demande les MVP qu'à ce moment", async () => {
    const fetchMock = mockApi(api);
    const { router } = renderApp("/joueurs");

    const bouton = await screen.findByRole("button", { name: "MVP et Honte" });
    expect(fetchMock.mock.calls.some(([r]) => r.url.endsWith("/hall-des-mvp"))).toBe(false);
    await userEvent.click(bouton);
    await waitFor(() => expect(router.state.location.search).toEqual({ vue: "honte" }));
    expect(await screen.findByRole("list", LISTE)).toBeInTheDocument();
  });

  it.each(["/hall-de-la-honte", "/classements?vue=dofd"])("redirige l'ancienne adresse %s", async (adresse) => {
    mockApi(api);
    const { router } = renderApp(adresse);

    expect(await screen.findByRole("list", LISTE)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/joueurs");
    expect(router.state.location.search).toEqual({ vue: "honte" });
  });
});

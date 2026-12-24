import { screen } from "@testing-library/react";
import type { Schemas } from "@/api/client";
import { mockApi } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const PHOTO = "https://cdn.discordapp.com/avatars/1/alice.png";

describe("Avatars des joueurs", () => {
  it("montre le champion favori d'un joueur, à défaut sa photo Discord, à défaut ses initiales", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [
        player({ id: 1, prenom: "Alice", riotId: "Alice#EUW", avatarUrl: PHOTO, championFavori: "Ahri" }),
        player({ id: 2, prenom: "Bob", riotId: "Bob#EUW", avatarUrl: PHOTO }),
        player({ id: 3, prenom: "Chloé", riotId: "Chloé#EUW", avatarUrl: null }),
      ],
      "GET /classements/5v5": { joueurs: [] },
    });
    renderApp("/joueurs?vue=liste");

    const image = async (nom: RegExp) => (await screen.findByRole("row", { name: nom })).querySelector("td a > span:first-child img");
    await vi.waitFor(async () => expect((await image(/Alice/))?.getAttribute("src")).toMatch(/Ahri/));
    expect(await image(/Bob/)).toHaveAttribute("src", PHOTO);
    expect(await image(/Chloé/)).toBeNull();
    expect(screen.getByRole("row", { name: /Chloé/ })).toHaveTextContent("CH");
  });

  const participant = (playerId: number, prenom: string, avatarUrl: string | null): Schemas["GameParticipantDto"] => ({
    playerId,
    prenom,
    riotId: `${prenom}#EUW`,
    rankTier: null,
    rankDivision: null,
    cost: 3,
    role: null,
    avatarUrl,
  });

  it("l'affiche sur la fiche du joueur", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players/7": player({ id: 7, prenom: "Aldric", riotId: "Aldric#EUW", avatarUrl: PHOTO }),
    });
    renderApp("/joueurs/7");

    expect(await screen.findByRole("img", { name: "Photo de Aldric" })).toHaveAttribute("src", PHOTO);
  });

  it("l'affiche sur la page de la Série", async () => {
    mockApi({
      "GET /auth/me": user(),
      "GET /players": [player({ id: 1, prenom: "Aldric", avatarUrl: PHOTO }), player({ id: 2, prenom: "Kuro", avatarUrl: null })],
      "GET /series/5": {
        seriesId: 5,
        soireeId: 7,
        format: 3,
        fearless: false,
        outcome: "EnCours",
        winningTeam: null,
        teamAWins: 0,
        teamBWins: 0,
        teamA: [participant(1, "Aldric", PHOTO), participant(2, "Kuro", null)],
        teamB: [],
        capitaineA: null,
        capitaineB: null,
        games: [],
      },
    });
    renderApp("/series/5");

    const equipe = await screen.findByRole("group", { name: "Équipe A" });
    await vi.waitFor(() => expect(equipe.querySelector(`img[src="${PHOTO}"]`)).not.toBeNull());
    expect(equipe).toHaveTextContent("KU");
  });

});

using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shameless.Tests.Integration.Infrastructure;
using static Shameless.Tests.Integration.Infrastructure.RapportsDeTest;

namespace Shameless.Tests.Integration;

/// <summary>
/// Fearless : la Draft de champions d'une game montre les champions réellement joués dans les games
/// précédentes de la Série, d'après les rapports du Companion. Elle n'empêche rien.
/// </summary>
public class FearlessTests(ApiFactory factory) : IntegrationTest(factory)
{
    private static readonly string[] Joues = [.. ChampionsA, .. ChampionsB];

    private sealed record Preparee(CreatedSerie Serie, string Code, string LienA, string LienB, string LienSpectateur);

    /// <summary>Une Série avec ses deux capitaines, ses liens et son code Companion.</summary>
    private async Task<Preparee> PreparerAsync(HttpClient client, bool fearless)
    {
        var serie = await CreateSerieAsync(client, format: 5, fearless: fearless);
        await ReadJsonAsync(await client.PutAsJsonAsync($"/series/{serie.SeriesId}/capitaines/A",
            new { designation = "Manuel", playerId = serie.TeamA[0] }, Ct));
        await ReadJsonAsync(await client.PutAsJsonAsync($"/series/{serie.SeriesId}/capitaines/B",
            new { designation = "Manuel", playerId = serie.TeamB[0] }, Ct));
        var liens = await ReadJsonAsync(await client.GetAsync($"/series/{serie.SeriesId}/liens", Ct));
        var code = await CodeCompanionAsync(client, serie.SeriesId);
        return new Preparee(serie, code,
            liens.GetProperty("lienCapitaineA").GetString()!,
            liens.GetProperty("lienCapitaineB").GetString()!,
            liens.GetProperty("lienSpectateur").GetString()!);
    }

    /// <summary>Lance une game (Équipe A en blue) et la termine par un rapport où chacun joue les champions donnés.</summary>
    private async Task<int> JouerAvecRapportAsync(HttpClient client, Preparee preparee, string riotMatchId, string[] championsA, string[] championsB)
    {
        var gameId = await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");
        await ReadJsonAsync(await EnvoyerRapportAsync(preparee.Code,
            Rapport(riotMatchId, teamASide: "blue", gagnante: "A", champions: [.. championsA, .. championsB])));
        return gameId;
    }

    /// <summary>La Draft de champions de la dernière game, ouverte par le « prêt » des deux Capitaines.</summary>
    private async Task<JsonElement> OuvrirAsync(HttpClient client, int seriesId)
    {
        var games = (await ReadJsonAsync(await client.GetAsync($"/series/{seriesId}", Ct))).GetProperty("games");
        var gameId = games[games.GetArrayLength() - 1].GetProperty("id").GetInt32();
        return await ReadJsonAsync(await client.GetAsync($"/games/{gameId}/draft-champions", Ct));
    }

    private async Task<JsonElement> LireParLienAsync(string lien) =>
        await ReadJsonAsync(await Factory.CreateAnonymousClient().GetAsync($"/liens/{Uri.EscapeDataString(lien)}/draft-champions", Ct));

    private static string[] ChampionsDejaJoues(JsonElement draft) =>
        draft.GetProperty("championsDejaJoues").EnumerateArray().Select(c => c.GetString()!).ToArray();

    [Fact]
    public async Task En_fearless_les_trois_vues_de_la_draft_exposent_les_champions_joues_dans_les_games_precedentes()
    {
        var client = Factory.CreateSignedInClient();
        var preparee = await PreparerAsync(client, fearless: true);
        await JouerAvecRapportAsync(client, preparee, "EUW1_8000000001", ChampionsA, ChampionsB);
        var suivante = await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");

        var ouverte = await OuvrirAsync(client, preparee.Serie.SeriesId);
        var organisateur = await ReadJsonAsync(await client.GetAsync($"/games/{suivante}/draft-champions", Ct));
        var capitaine = await LireParLienAsync(preparee.LienA);
        var spectateur = await LireParLienAsync(preparee.LienSpectateur);

        Assert.Equal(suivante, ouverte.GetProperty("gameId").GetInt32());
        foreach (var draft in new[] { ouverte, organisateur, capitaine, spectateur })
            Assert.Equal(Joues.Order(), ChampionsDejaJoues(draft).Order());
    }

    [Fact]
    public async Task Un_champion_deja_joue_ne_se_bannit_plus_mais_reste_pickable()
    {
        var client = Factory.CreateSignedInClient();
        var preparee = await PreparerAsync(client, fearless: true);
        await JouerAvecRapportAsync(client, preparee, "EUW1_8000000011", ChampionsA, ChampionsB);
        await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");
        await OuvrirAsync(client, preparee.Serie.SeriesId);
        Task<HttpResponseMessage> JouerAsync(int tour, string championId) => Factory.CreateAnonymousClient().PostAsJsonAsync(
            $"/liens/{Uri.EscapeDataString(tour % 2 == 1 ? preparee.LienB : preparee.LienA)}/draft-champions/actions", new { tour, championId }, Ct);

        // Le bannir ne servirait à rien : il ne peut déjà plus être joué. Tour 1 : ban de l'Équipe B (blue).
        await AssertRefusAsync(await JouerAsync(1, "Garen"), HttpStatusCode.Conflict, "déjà joué");

        // Les Sides alternent : l'Équipe A est en red, B en blue. Tours 1 à 6 bans, tour 7 pick blue (B) d'un champion joué.
        string[] tours = ["Annie", "Ashe", "Braum", "Fiora", "Galio", "Irelia", "Jinx"];
        for (var tour = 1; tour <= tours.Length; tour++)
            Assert.Equal(HttpStatusCode.OK, (await JouerAsync(tour, tours[tour - 1])).StatusCode);

        var draft = await LireParLienAsync(preparee.LienSpectateur);
        Assert.Equal(tours, draft.GetProperty("actions").EnumerateArray().Select(a => a.GetProperty("championId").GetString()));
        Assert.Equal(Joues.Order(), ChampionsDejaJoues(draft).Order());
    }

    [Fact]
    public async Task Seules_les_games_precedentes_de_la_serie_comptent_sans_doublon()
    {
        var client = Factory.CreateSignedInClient();
        var preparee = await PreparerAsync(client, fearless: true);
        string[] autresA = ["Garen", "Irelia", "Janna", "Karma", "Lulu"];
        string[] autresB = ["Darius", "Malphite", "Pyke", "Riven", "Sona"];
        var premiere = await JouerAvecRapportAsync(client, preparee, "EUW1_8000000021", ChampionsA, ChampionsB);
        await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");
        var deuxieme = (await OuvrirAsync(client, preparee.Serie.SeriesId)).GetProperty("gameId").GetInt32();
        await EnvoyerRapportAsync(preparee.Code,
            Rapport("EUW1_8000000022", teamASide: "blue", gagnante: "B", champions: [.. autresA, .. autresB]));
        var troisieme = await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");
        await OuvrirAsync(client, preparee.Serie.SeriesId);

        var draftDeuxieme = await ReadJsonAsync(await client.GetAsync($"/games/{deuxieme}/draft-champions", Ct));
        var draftTroisieme = await ReadJsonAsync(await client.GetAsync($"/games/{troisieme}/draft-champions", Ct));

        Assert.NotEqual(premiere, deuxieme);
        Assert.Equal(Joues.Order(), ChampionsDejaJoues(draftDeuxieme).Order());
        Assert.Equal(
            ["Ahri", "Darius", "Ezreal", "Garen", "Irelia", "Janna", "Jinx", "Karma", "LeeSin", "Lulu",
             "Malphite", "Nami", "Orianna", "Pyke", "Riven", "Sona", "Thresh", "Zed"],
            ChampionsDejaJoues(draftTroisieme).Order());
    }

    [Fact]
    public async Task Une_game_terminee_sans_rapport_n_ajoute_aucun_champion()
    {
        var client = Factory.CreateSignedInClient();
        var preparee = await PreparerAsync(client, fearless: true);
        await PlayAndWinAsync(client, preparee.Serie.SeriesId, "A");
        await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");

        var draft = await OuvrirAsync(client, preparee.Serie.SeriesId);

        Assert.Empty(ChampionsDejaJoues(draft));
    }

    [Theory]
    [InlineData(true)] // un joueur sur un compte que le site ne connaît pas
    [InlineData(false)] // vainqueur saisi à la main
    public async Task Un_champion_que_le_rapport_ne_donne_pas_vient_de_la_draft(bool avecRapport)
    {
        var client = Factory.CreateSignedInClient();
        var preparee = await PreparerAsync(client, fearless: true);
        var gameId = await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");
        await OuvrirAsync(client, preparee.Serie.SeriesId);
        string[] tours = ["Annie", "Ashe", "Braum", "Fiora", "Galio", "Irelia", "Malphite"]; // six bans, puis un pick
        for (var tour = 1; tour <= tours.Length; tour++)
            await ReadJsonAsync(await Factory.CreateAnonymousClient().PostAsJsonAsync(
                $"/liens/{Uri.EscapeDataString(tour % 2 == 1 ? preparee.LienA : preparee.LienB)}/draft-champions/actions",
                new { tour, championId = tours[tour - 1] }, Ct));
        if (avecRapport)
            await ReadJsonAsync(await EnvoyerRapportAsync(preparee.Code,
                Rapport("EUW1_8000000041", teamASide: "blue", gagnante: "A", equipeA: ["Smurf1", "A2", "A3", "A4", "A5"])));
        else
            await ReadJsonAsync(await client.PutAsJsonAsync($"/games/{gameId}/result", new { winner = "A" }, Ct));
        await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");

        var draft = await OuvrirAsync(client, preparee.Serie.SeriesId);

        string[] attendus = avecRapport ? [.. ChampionsA[1..], .. ChampionsB, "Malphite"] : ["Malphite"];
        Assert.Equal(attendus.Order(), ChampionsDejaJoues(draft).Order());
    }

    [Fact]
    public async Task Sans_fearless_la_liste_des_champions_deja_joues_est_absente()
    {
        var client = Factory.CreateSignedInClient();
        var preparee = await PreparerAsync(client, fearless: false);
        await JouerAvecRapportAsync(client, preparee, "EUW1_8000000031", ChampionsA, ChampionsB);
        var suivante = await PlayGameAsync(client, preparee.Serie.SeriesId, "blue");

        var ouverte = await OuvrirAsync(client, preparee.Serie.SeriesId);
        var organisateur = await ReadJsonAsync(await client.GetAsync($"/games/{suivante}/draft-champions", Ct));
        var capitaine = await LireParLienAsync(preparee.LienB);
        var spectateur = await LireParLienAsync(preparee.LienSpectateur);

        foreach (var draft in new[] { ouverte, organisateur, capitaine, spectateur })
            Assert.Equal(JsonValueKind.Null, draft.GetProperty("championsDejaJoues").ValueKind);
    }
}

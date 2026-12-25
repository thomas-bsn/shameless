using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>Un Administrateur retire un Joueur : sa fiche et sa place dans le Picker partent, ses games restent.</summary>
public class RetirerJoueurTests(ApiFactory factory) : IntegrationTest(factory)
{
    private async Task<int[]> JoueursAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<JsonElement>("/players", Ct)).EnumerateArray().Select(p => p.GetProperty("id").GetInt32()).ToArray();

    [Fact]
    public async Task Ses_games_restent_mais_sa_fiche_et_les_classements_ne_le_montrent_plus()
    {
        var admin = Factory.CreateAdminClient();
        var serie = await CreateSerieAsync(admin, format: 1);
        var gameId = await PlayAndWinAsync(admin, serie.SeriesId, "A");
        var id = serie.TeamA[1];
        var avant = await admin.GetStringAsync($"/games/{gameId}", Ct);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/players/{id}", Ct)).StatusCode);

        Assert.DoesNotContain(id, await JoueursAsync(admin));
        Assert.Equal(9, (await JoueursAsync(admin)).Length);
        await AssertRefusAsync(await admin.GetAsync($"/players/{id}", Ct), HttpStatusCode.NotFound, "retiré");
        await AssertRefusAsync(await admin.GetAsync($"/players/{id}/fiche", Ct), HttpStatusCode.NotFound);
        Assert.DoesNotContain("\"A2\"", await admin.GetStringAsync("/classements/5v5", Ct));
        Assert.DoesNotContain("\"A2\"", await admin.GetStringAsync("/classements/soloq", Ct));
        Assert.Equal(avant, await admin.GetStringAsync($"/games/{gameId}", Ct));
        await AssertRefusAsync(await admin.DeleteAsync($"/players/{id}", Ct), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Une_ancienne_game_se_corrige_encore_avec_lui()
    {
        var admin = Factory.CreateAdminClient();
        var serie = await CreateSerieAsync(admin, format: 1);
        var gameId = await PlayAndWinAsync(admin, serie.SeriesId, "A");
        (await admin.DeleteAsync($"/players/{serie.TeamA[1]}", Ct)).EnsureSuccessStatusCode();

        var reponse = await admin.PutAsJsonAsync($"/games/{gameId}/correction", new { winner = "B", serie.TeamA, serie.TeamB }, Ct);

        Assert.True(reponse.IsSuccessStatusCode, await reponse.Content.ReadAsStringAsync(Ct));
    }

    [Fact]
    public async Task Il_ne_se_choisit_plus_pour_une_serie()
    {
        var admin = Factory.CreateAdminClient();
        await OpenSoireeAsync(admin);
        var ids = await CreatePlayersAsync(admin, "J1", "J2", "J3", "J4", "J5", "J6", "J7", "J8", "J9", "J10", "J11");
        (await admin.DeleteAsync($"/players/{ids[0]}", Ct)).EnsureSuccessStatusCode();

        await AssertRefusAsync(await admin.PutAsJsonAsync("/soirees/open/picker/selection", new { playerIds = ids[..10] }, Ct),
            HttpStatusCode.BadRequest, "retiré");
        await AssertRefusAsync(await admin.PostAsJsonAsync("/series", new { teamA = ids[..5], teamB = ids[5..10], format = 1, fearless = false }, Ct),
            HttpStatusCode.BadRequest, "retiré");
    }

    [Fact]
    public async Task Dans_une_serie_en_cours_il_ne_se_retire_pas()
    {
        var admin = Factory.CreateAdminClient();
        var serie = await CreateSerieAsync(admin);

        await AssertRefusAsync(await admin.DeleteAsync($"/players/{serie.TeamB[0]}", Ct), HttpStatusCode.Conflict, "série en cours");

        Assert.Contains(serie.TeamB[0], await JoueursAsync(admin));
    }

    [Fact]
    public async Task Ses_comptes_discord_sont_delies_et_peuvent_se_lier_a_un_autre_joueur_mais_plus_a_lui()
    {
        var admin = Factory.CreateAdminClient();
        var ids = await CreatePlayersAsync(admin, "Alice", "Bob");
        await LierADiscordAsync(ids[0], "4242");
        var alice = Factory.CreateSignedInClient("4242");

        (await admin.DeleteAsync($"/players/{ids[0]}", Ct)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NotFound, (await alice.GetAsync("/players/me", Ct)).StatusCode);
        await AssertRefusAsync(await alice.PostAsJsonAsync("/players/link", new { playerId = ids[0] }, Ct), HttpStatusCode.NotFound);
        Assert.True((await alice.PostAsJsonAsync("/players/link", new { playerId = ids[1] }, Ct)).IsSuccessStatusCode);
    }

    [Fact]
    public async Task Ajouter_de_nouveau_son_compte_riot_le_fait_revenir_avec_ses_games_et_son_cost()
    {
        var admin = Factory.CreateAdminClient();
        var serie = await CreateSerieAsync(admin, format: 1);
        await PlayAndWinAsync(admin, serie.SeriesId, "A");
        var id = serie.TeamA[1];
        await ReadJsonAsync(await admin.PutAsJsonAsync($"/players/{id}/cost", new { cost = 5.5 }, Ct));
        (await admin.DeleteAsync($"/players/{id}", Ct)).EnsureSuccessStatusCode();

        var apercu = await admin.GetFromJsonAsync<JsonElement>("/players/riot-preview?riotId=A2%23EUW", Ct);
        Assert.False(apercu.GetProperty("alreadyRegistered").GetBoolean());
        var revenu = await ReadJsonAsync(await admin.PostAsJsonAsync("/players", new { prenom = "Alix", riotId = "A2#EUW" }, Ct));

        Assert.Equal(id, revenu.GetProperty("id").GetInt32());
        var joueur = await admin.GetFromJsonAsync<JsonElement>($"/players/{id}", Ct);
        Assert.Equal("Alix", joueur.GetProperty("prenom").GetString());
        Assert.Equal(5.5m, joueur.GetProperty("currentCost").GetDecimal());
        Assert.True((await admin.GetAsync($"/players/{id}/fiche", Ct)).IsSuccessStatusCode);
        Assert.Contains(id, await JoueursAsync(admin));
    }
}

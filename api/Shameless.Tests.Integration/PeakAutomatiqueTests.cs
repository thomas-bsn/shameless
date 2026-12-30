using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Shameless.Application.Interfaces;
using Shameless.Application.Joueurs;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>Le Peak relevé tout seul avec OP.GG et le rang actuel (ADR 0036).</summary>
public class PeakAutomatiqueTests(ApiFactory factory) : IntegrationTest(factory)
{
    private static readonly DateTimeOffset Mars = new(2026, 3, 10, 20, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task Ajouter_un_joueur_enregistre_le_meilleur_des_deux_dernieres_saisons_et_releve_son_cost()
    {
        var (client, _) = Clients(Mars);
        Factory.Opgg.Peaks["Chloe#EUW"] = [new("S24", "CHALLENGER", null, 900), new("S25", "DIAMOND", 4, 38), new("S26", "EMERALD", 2, 9)];
        var id = await CreatePlayerAsync(client, "Chloe");

        await CompleterLesJoueursAsync();

        var joueur = await JoueurAsync(client, id);
        Assert.Equal(("DIAMOND", 4, "S25", 38), Peak(joueur));
        Assert.Equal(2.48m, joueur.GetProperty("currentCost").GetDecimal()); // Gold IV : 0,7 × 2 + 0,3 × 3,6
    }

    [Fact]
    public async Task Opgg_en_panne_n_empeche_pas_l_ajout_et_l_actualisation_suivante_relit_le_peak()
    {
        var (client, _) = Clients(Mars);
        Factory.Opgg.Peaks["Chloe#EUW"] = [new("S26", "EMERALD", 2, 9)];
        Factory.Opgg.EnPanne = true;
        var id = await CreatePlayerAsync(client, "Chloe");
        await CompleterLesJoueursAsync();
        Assert.Null(Peak(await JoueurAsync(client, id)).Tier);

        Factory.Opgg.EnPanne = false;
        await ActualiserAsync();

        Assert.Equal(("EMERALD", 2, "S26", 9), Peak(await JoueurAsync(client, id)));
    }

    [Fact]
    public async Task Le_rang_actuel_releve_le_peak_et_redescendre_ne_le_baisse_pas()
    {
        var (client, _) = Clients(Mars);
        Factory.Opgg.Peaks["Chloe#EUW"] = [new("S26", "EMERALD", 2, 9)];
        var id = await CreatePlayerAsync(client, "Chloe");
        await CompleterLesJoueursAsync();
        var appels = Factory.Opgg.Appels;

        Factory.Riot.AddAccount("Chloe#EUW", "EMERALD", "I", 50);
        await ActualiserAsync();
        Factory.Riot.AddAccount("Chloe#EUW", "GOLD", "I", 0);
        await ActualiserAsync();

        Assert.Equal(("EMERALD", 1, "S26", 50), Peak(await JoueurAsync(client, id)));
        Assert.Equal(appels, Factory.Opgg.Appels); // un Peak récent : l'actualisation automatique ne relit pas OP.GG
    }

    [Fact]
    public async Task Debut_janvier_le_rang_actuel_ne_passe_pas_pour_un_peak_de_la_nouvelle_saison()
    {
        var (client, _) = Clients(Mars);
        Factory.Opgg.Peaks["Chloe#EUW"] = [new("S26", "EMERALD", 2, 9)];
        var id = await CreatePlayerAsync(client, "Chloe");
        await CompleterLesJoueursAsync();
        Factory.Riot.AddAccount("Chloe#EUW", "DIAMOND", "I", 50);

        Factory.Clock.SetUtcNow(new(2027, 1, 3, 12, 0, 0, TimeSpan.Zero));
        await ActualiserAsync();
        Assert.Equal(("EMERALD", 2, "S26", 9), Peak(await PeakEnBaseAsync(id)));

        Factory.Clock.SetUtcNow(new(2027, 1, 20, 12, 0, 0, TimeSpan.Zero));
        await ActualiserAsync();
        Assert.Equal(("DIAMOND", 1, "S27", 50), Peak(await PeakEnBaseAsync(id)));
    }

    [Theory]
    [InlineData("MASTER", "S26", "MASTER", "S26")]   // déclaré plus haut : gardé
    [InlineData("SILVER", "S26", "EMERALD", "S26")]  // OP.GG a mieux
    [InlineData("MASTER", "S24", "EMERALD", "S26")]  // trop ancien pour compter
    public async Task Actualiser_un_joueur_garde_un_peak_declare_recent_et_plus_haut(string tier, string saison, string attendu, string saisonAttendue)
    {
        var (client, admin) = Clients(Mars);
        var id = await CreatePlayerAsync(client, "Chloe");
        await ReadJsonAsync(await admin.PostAsJsonAsync($"/players/{id}/peak", new { peakTier = tier, peakDivision = 4, peakSeason = saison, peakLp = 0 }, Ct));
        Factory.Opgg.Peaks["Chloe#EUW"] = [new("S26", "EMERALD", 2, 9)];

        await ServiceAsync(s => s.RefreshRiotAsync(id));

        var peak = Peak(await JoueurAsync(client, id));
        Assert.Equal((attendu, saisonAttendue), (peak.Tier, peak.Saison));
    }

    [Fact]
    public async Task Changer_de_compte_riot_remplace_le_peak_de_l_ancien()
    {
        var (client, _) = Clients(Mars);
        Factory.Opgg.Peaks["Chloe#EUW"] = [new("S26", "MASTER", null, 100)];
        var id = await CreatePlayerAsync(client, "Chloe");
        await CompleterLesJoueursAsync();
        Factory.Riot.AddAccount("Autre#EUW", "SILVER", "I");
        Factory.Opgg.Peaks["Autre#EUW"] = [new("S26", "GOLD", 3, 20)];

        await ServiceAsync(s => s.ModifierAsync(id, "Chloe", "Autre#EUW"));

        Assert.Equal(("GOLD", 3, "S26", 20), Peak(await JoueurAsync(client, id)));
    }

    [Fact]
    public async Task Changer_de_compte_pendant_une_panne_de_riot_ne_donne_pas_le_rang_de_l_ancien_comme_peak()
    {
        var (client, _) = Clients(Mars);
        var id = await CreatePlayerAsync(client, "Chloe", "DIAMOND", "I");
        await CompleterLesJoueursAsync();
        Factory.Riot.AddAccount("Autre#EUW", "SILVER", "I");
        Factory.Opgg.Peaks["Autre#EUW"] = [new("S26", "GOLD", 3, 20)];

        Factory.Riot.RangsIndisponibles = true;
        await ServiceAsync(s => s.ModifierAsync(id, "Chloe", "Autre#EUW"));
        Factory.Riot.RangsIndisponibles = false;
        await ActualiserAsync();

        var joueur = await JoueurAsync(client, id);
        Assert.Equal("SILVER", joueur.GetProperty("rankTier").GetString());
        Assert.Equal(("GOLD", 3, "S26", 20), Peak(joueur));
    }

    [Fact]
    public async Task Pendant_le_placement_le_peak_se_remplit_sans_relever_le_cost()
    {
        var (client, _) = Clients(Mars);
        var serie = await CreateSerieAsync(client, format: 5);
        var a1 = serie.TeamA[0];
        await JouerAsync(client, serie.SeriesId);
        var avant = await JoueurAsync(client, a1);
        var riotId = avant.GetProperty("riotId").GetString()!;

        Factory.Riot.AddAccount(riotId, "DIAMOND", "I", 50);
        Factory.Opgg.Peaks[riotId] = [new("S26", "DIAMOND", 1, 50)];
        await ActualiserAsync();
        await ServiceAsync(s => s.RefreshRiotAsync(a1));

        var pendant = await JoueurAsync(client, a1);
        Assert.Equal("DIAMOND", pendant.GetProperty("rankTier").GetString());
        Assert.Equal(("DIAMOND", 1, "S26", 50), Peak(pendant));
        Assert.Equal(avant.GetProperty("currentCost").GetDecimal(), pendant.GetProperty("currentCost").GetDecimal());

        // Placement fini : le Peak se relève pour l'affichage, le cost ne bouge plus.
        for (var i = 0; i < 4; i++) await JouerAsync(client, serie.SeriesId, i is 1 or 2 ? "B" : "A");
        var fini = (await JoueurAsync(client, a1)).GetProperty("currentCost").GetDecimal();
        await ActualiserAsync();
        var apres = await JoueurAsync(client, a1);
        Assert.Equal(("DIAMOND", 1, "S26", 50), Peak(apres));
        Assert.Equal(fini, apres.GetProperty("currentCost").GetDecimal());
    }

    [Fact]
    public async Task Changer_de_compte_en_plein_placement_relit_quand_meme_le_peak()
    {
        var (client, _) = Clients(Mars);
        var serie = await CreateSerieAsync(client, format: 5);
        var a1 = serie.TeamA[0];
        await JouerAsync(client, serie.SeriesId);
        Factory.Riot.AddAccount("Autre#EUW", "SILVER", "I");
        Factory.Opgg.Peaks["Autre#EUW"] = [new("S26", "GOLD", 3, 20)];

        await ServiceAsync(s => s.ModifierAsync(a1, "Alice", "Autre#EUW"));

        Assert.Equal(("GOLD", 3, "S26", 20), Peak(await JoueurAsync(client, a1)));
    }

    /// <summary>Joue une game et la termine par un rapport noté.</summary>
    private async Task JouerAsync(HttpClient client, int seriesId, string gagnante = "A")
    {
        await PlayGameAsync(client, seriesId, teamASide: "blue");
        await ReadJsonAsync(await EnvoyerRapportAsync(await CodeCompanionAsync(client, seriesId), RapportsDeTest.Rapport(
            $"EUW1_9673{_rapports++:D5}", "blue", gagnante, statsDe: CostMensuelTests.StatsNotees, donnees: new { gameMode = "CLASSIC" })));
    }

    private int _rapports;

    private (HttpClient Client, HttpClient Admin) Clients(DateTimeOffset maintenant)
    {
        var clients = (Factory.CreateSignedInClient(), Factory.CreateAdminClient());
        Factory.Clock.SetUtcNow(maintenant);
        return clients;
    }

    private Task ActualiserAsync() => ServiceAsync(s => s.RefreshAllRanksAsync());

    private async Task ServiceAsync(Func<IPlayerService, Task> action)
    {
        using var scope = Factory.Services.CreateScope();
        await action(scope.ServiceProvider.GetRequiredService<IPlayerService>());
    }

    private async Task<JsonElement> JoueurAsync(HttpClient client, int id) =>
        await ReadJsonAsync(await client.GetAsync($"/players/{id}", Ct));

    /// <summary>Sans passer par une session, que l'avance de l'horloge fait expirer.</summary>
    private async Task<JsonElement> PeakEnBaseAsync(int id)
    {
        JsonElement joueur = default;
        await ServiceAsync(async s => joueur = JsonSerializer.SerializeToElement(await s.GetPlayerAsync(id), JsonSerializerOptions.Web));
        return joueur;
    }

    private static (string? Tier, int? Division, string? Saison, int Lp) Peak(JsonElement joueur) =>
        (joueur.GetProperty("peakTier").GetString(),
            joueur.GetProperty("peakDivision") is { ValueKind: JsonValueKind.Number } d ? d.GetInt32() : null,
            joueur.GetProperty("peakSeason").GetString(), joueur.GetProperty("peakLp").GetInt32());
}

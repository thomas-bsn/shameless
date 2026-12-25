using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Shameless.Application.BackgroundJobs;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>
/// Le DM de chaque Lien capitaine, vu par l'organisateur (<c>dmA</c> et <c>dmB</c> de
/// <c>GET /series/{id}/liens</c>) : le bot rend compte d'un DM parti (<c>dm-envoye</c>) ou raté
/// (<c>dm-echec</c>, ADR 0017), et ce qui n'est pas arrivé au bon Capitaine avec le bon lien est à envoyer à la main.
/// </summary>
public class DmDesCapitainesTests(ApiFactory factory) : IntegrationTest(factory)
{
    private Task PublierAsync() =>
        Factory.Services.GetServices<IHostedService>().OfType<PublicationWebhooksBotJob>().Single().PublierAsync(Ct);

    private async Task<(string? Etat, string? Capitaine)> DmAsync(HttpClient client, int seriesId, string equipe = "A") =>
        Dm(await ReadJsonAsync(await client.GetAsync($"/series/{seriesId}/liens", Ct)), equipe);

    private static (string? Etat, string? Capitaine) Dm(JsonElement liens, string equipe = "A")
    {
        var dm = liens.GetProperty($"dm{equipe}");
        return (dm.GetProperty("etat").GetString(), dm.GetProperty("capitaine").GetString());
    }

    private Task<HttpResponseMessage> SignalerAsync(int seriesId, string equipe, string? raison) =>
        Factory.CreateBotClient().PostAsJsonAsync($"/bot/series/{seriesId}/liens-capitaine/{equipe}/dm-echec", new { raison }, Ct);

    private Task<HttpResponseMessage> EnvoyeAsync(int seriesId, string equipe = "A") =>
        Factory.CreateBotClient().PostAsync($"/bot/series/{seriesId}/liens-capitaine/{equipe}/dm-envoye", null, Ct);

    private async Task<JsonElement> RenouvelerAsync(HttpClient client, int seriesId) =>
        await ReadJsonAsync(await client.PostAsync($"/series/{seriesId}/liens/A/renouveler", null, Ct));

    private async Task DesignerAsync(HttpClient client, int seriesId, string equipe, int playerId) =>
        await ReadJsonAsync(await client.PutAsJsonAsync($"/series/{seriesId}/capitaines/{equipe}",
            new { designation = "Manuel", playerId }, Ct));

    /// <summary>Une Série dont les Capitaines sont A1 et B1, tous deux liés à un compte Discord.</summary>
    private async Task<(HttpClient Client, CreatedSerie Serie)> SerieAvecCapitainesAsync()
    {
        var client = Factory.CreateSignedInClient();
        var serie = await CreateSerieAsync(client);
        await LierADiscordAsync(serie.TeamA[0], "111111111111111111");
        await LierADiscordAsync(serie.TeamB[0], "222222222222222222");
        await DesignerAsync(client, serie.SeriesId, "A", serie.TeamA[0]);
        await DesignerAsync(client, serie.SeriesId, "B", serie.TeamB[0]);
        return (client, serie);
    }

    [Fact]
    public async Task Le_dm_est_en_cours_puis_envoye_quand_le_bot_le_confirme_pour_la_bonne_equipe()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        Assert.Equal(("en_cours", "A1"), await DmAsync(client, serie.SeriesId));

        await PublierAsync();
        var reponse = await EnvoyeAsync(serie.SeriesId);

        Assert.Equal(HttpStatusCode.NoContent, reponse.StatusCode);
        Assert.Equal(("envoye", "A1"), await DmAsync(client, serie.SeriesId));
        Assert.NotEqual("envoye", (await DmAsync(client, serie.SeriesId, "B")).Etat);
    }

    [Theory]
    [InlineData("compte_non_lie")]
    [InlineData("dm_ferme")]
    [InlineData("autre")]
    public async Task Un_echec_remonte_par_le_bot_est_lu_par_l_organisateur_pour_la_bonne_equipe(string raison)
    {
        var (client, serie) = await SerieAvecCapitainesAsync();

        var reponse = await SignalerAsync(serie.SeriesId, "B", raison);

        Assert.Equal(HttpStatusCode.NoContent, reponse.StatusCode);
        Assert.Equal((raison, "B1"), await DmAsync(client, serie.SeriesId, "B"));
        Assert.Equal("en_cours", (await DmAsync(client, serie.SeriesId)).Etat);
    }

    [Fact]
    public async Task Un_capitaine_sans_compte_discord_lie_est_signale_des_la_creation()
    {
        var client = Factory.CreateSignedInClient();
        var serie = await CreateSerieAsync(client);
        Assert.Equal(("sans_capitaine", null), await DmAsync(client, serie.SeriesId));

        await DesignerAsync(client, serie.SeriesId, "A", serie.TeamA[0]);

        Assert.Equal(("compte_non_lie", "A1"), await DmAsync(client, serie.SeriesId));
    }

    [Fact]
    public async Task Sans_bot_lie_c_est_a_l_organisateur_d_envoyer_le_lien()
    {
        await using var sansBot = Factory.WithWebHostBuilder(b => b.UseSetting("Bot:Url", ""));
        var client = sansBot.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        await TestSession.CompleteLoginAsync(client, Factory.Discord.AddUser("1001", "joueur", TestSession.GuildId));
        var serie = await CreateSerieAsync(client);
        await DesignerAsync(client, serie.SeriesId, "A", serie.TeamA[0]);

        Assert.Equal(("aucun_bot", "A1"), await DmAsync(client, serie.SeriesId));
    }

    [Fact]
    public async Task Un_bot_qui_echoue_plusieurs_fois_est_injoignable_puis_envoye_s_il_revient()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        Factory.Bot.RepondreAuWebhook(Enumerable.Repeat(FakeBot.Panne(), 12).ToArray());

        await PublierAsync();
        Assert.Equal("en_cours", (await DmAsync(client, serie.SeriesId)).Etat);
        for (var i = 0; i < 2; i++)
        {
            Factory.Clock.Advance(TimeSpan.FromMinutes(1));
            await PublierAsync();
        }
        Assert.Equal(("bot_injoignable", "A1"), await DmAsync(client, serie.SeriesId));

        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        Factory.Bot.Reset();
        await PublierAsync();
        await EnvoyeAsync(serie.SeriesId);
        Assert.Equal("envoye", (await DmAsync(client, serie.SeriesId)).Etat);
    }

    [Fact]
    public async Task Un_evenement_refuse_par_le_bot_est_abandonne_donc_injoignable()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        Factory.Bot.RepondreAuWebhook(Enumerable.Repeat(FakeBot.Statut(HttpStatusCode.UnprocessableEntity), 4).ToArray());

        await PublierAsync();

        Assert.Equal("bot_injoignable", (await DmAsync(client, serie.SeriesId)).Etat);
    }

    [Fact]
    public async Task Un_bot_qui_accepte_l_evenement_sans_rendre_compte_du_dm_ne_compte_pas_comme_un_envoi()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();

        await PublierAsync();

        Assert.Equal(("autre", "A1"), await DmAsync(client, serie.SeriesId));
    }

    [Fact]
    public async Task Renouveler_le_lien_ou_changer_de_capitaine_rend_le_dm_envoye_inutile()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        await PublierAsync();
        await EnvoyeAsync(serie.SeriesId);
        await EnvoyeAsync(serie.SeriesId, "B");

        Assert.Equal(("lien_renouvele", "A1"), Dm(await RenouvelerAsync(client, serie.SeriesId)));
        await DesignerAsync(client, serie.SeriesId, "B", serie.TeamB[1]);

        Assert.Equal(("lien_renouvele", "B2"), await DmAsync(client, serie.SeriesId, "B"));
    }

    [Fact]
    public async Task Renouveler_apres_un_echec_ne_laisse_pas_croire_que_le_bot_enverra_le_nouveau_lien()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        await PublierAsync();
        await SignalerAsync(serie.SeriesId, "A", "dm_ferme");

        Assert.Equal("lien_renouvele", Dm(await RenouvelerAsync(client, serie.SeriesId)).Etat);
    }

    [Fact]
    public async Task Un_lien_renouvele_avant_toute_tentative_part_normalement()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        Assert.Equal("en_cours", Dm(await RenouvelerAsync(client, serie.SeriesId)).Etat);

        await PublierAsync();
        await EnvoyeAsync(serie.SeriesId);

        Assert.Equal("envoye", (await DmAsync(client, serie.SeriesId)).Etat);
    }

    [Fact]
    public async Task Un_compte_rendu_arrive_apres_le_renouvellement_ne_dit_pas_le_nouveau_lien_envoye()
    {
        var (client, serie) = await SerieAvecCapitainesAsync();
        // teams_formed passe, puis le DM part mais le bot échoue à en rendre compte.
        Factory.Bot.RepondreAuWebhook(FakeBot.Statut(HttpStatusCode.OK), FakeBot.Statut(HttpStatusCode.InternalServerError));
        await PublierAsync();
        await RenouvelerAsync(client, serie.SeriesId);

        // Au nouvel essai, le bot ne renvoie pas de DM à ce Capitaine : il confirme le premier.
        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        await PublierAsync();
        await EnvoyeAsync(serie.SeriesId);

        Assert.Equal("lien_renouvele", (await DmAsync(client, serie.SeriesId)).Etat);
    }

    [Fact]
    public async Task Un_compte_rendu_est_refuse_pour_une_serie_une_equipe_ou_une_raison_inconnue()
    {
        var (_, serie) = await SerieAvecCapitainesAsync();

        await AssertRefusAsync(await SignalerAsync(999, "A", "dm_ferme"), HttpStatusCode.NotFound);
        await AssertRefusAsync(await SignalerAsync(serie.SeriesId, "C", "dm_ferme"), HttpStatusCode.BadRequest);
        await AssertRefusAsync(await SignalerAsync(serie.SeriesId, "A", "inconnue"), HttpStatusCode.BadRequest);
        Assert.Equal(HttpStatusCode.BadRequest, (await SignalerAsync(serie.SeriesId, "A", null)).StatusCode);
        await AssertRefusAsync(await EnvoyeAsync(999), HttpStatusCode.NotFound);
        await AssertRefusAsync(await EnvoyeAsync(serie.SeriesId, "C"), HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Un_compte_rendu_pour_une_equipe_sans_capitaine_est_refuse()
    {
        var client = Factory.CreateSignedInClient();
        var serie = await CreateSerieAsync(client);

        await AssertRefusAsync(await SignalerAsync(serie.SeriesId, "A", "dm_ferme"), HttpStatusCode.Conflict);
        await AssertRefusAsync(await EnvoyeAsync(serie.SeriesId), HttpStatusCode.Conflict);
    }

    [Theory]
    [InlineData("dm-echec")]
    [InlineData("dm-envoye")]
    public async Task Seul_le_bot_rend_compte_d_un_dm(string route)
    {
        var (client, serie) = await SerieAvecCapitainesAsync();

        var reponse = await client.PostAsJsonAsync($"/bot/series/{serie.SeriesId}/liens-capitaine/A/{route}", new { raison = "dm_ferme" }, Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
    }
}

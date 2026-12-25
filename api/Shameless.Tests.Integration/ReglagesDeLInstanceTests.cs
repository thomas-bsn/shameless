using Shameless.Application.Entities;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.Extensions.Options;
using Shameless.Application.BackgroundJobs;
using Shameless.Application.Clips;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>Admin > Réglages : la base l'emporte, la variable ou la valeur par défaut reste le repli (ADR 0025).</summary>
public class ReglagesDeLInstanceTests(ApiFactory factory) : IntegrationTest(factory)
{
    private const string Route = "/administration/reglages";
    private const string Cle = "RGAPI-00000000-test-0000-0000-000000000000";

    /// <summary>Un corps complet : ce qui n'est pas donné revient à son repli.</summary>
    private static object Corps(bool? active = null, int? heures = null, int? fermeture = null, int? vote = null, int? clip = null, string? fuseau = null, bool? prive = null, bool? artworks = null) =>
        new
        {
            actualisationActive = active, actualisationHeures = heures, fermetureSoireeMinutes = fermeture,
            dureeDuVoteMinutes = vote, tailleMaxClipMo = clip, fuseauHoraire = fuseau, sitePublic = !prive, fondEnClips = !artworks, theme = artworks == true ? "Noel" : null
        };

    private static async Task<JsonElement> ReglerAsync(HttpClient admin, object corps) =>
        await ReadJsonAsync(await admin.PutAsJsonAsync(Route, corps, Ct));

    private static Task<HttpResponseMessage> EnregistrerCleAsync(HttpClient admin, string cle) =>
        admin.PutAsJsonAsync($"{Route}/cle-riot", new { cle }, Ct);

    private static async Task<(bool EnPlace, string Source)> CleAsync(HttpClient admin)
    {
        var cle = (await admin.GetFromJsonAsync<JsonElement>(Route, Ct)).GetProperty("cleRiot");
        return (cle.GetProperty("enPlace").GetBoolean(), cle.GetProperty("source").GetString()!);
    }

    private static string? JetonDesAppelsRiot(IServiceProvider services) =>
        services.GetRequiredService<IHttpClientFactory>().CreateClient("IRiotService").DefaultRequestHeaders
            .TryGetValues("X-Riot-Token", out var valeurs) ? valeurs.Single() : null;

    [Fact]
    public async Task Sans_reglage_chaque_valeur_est_son_repli()
    {
        var reglages = await Factory.CreateAdminClient().GetFromJsonAsync<JsonElement>(Route, Ct);

        Assert.True(reglages.GetProperty("actualisationActive").GetProperty("valeur").GetBoolean());
        Assert.Equal(24, reglages.GetProperty("actualisationHeures").GetProperty("valeur").GetInt32());
        Assert.Equal(180, reglages.GetProperty("fermetureSoireeMinutes").GetProperty("valeur").GetInt32());
        Assert.Equal(10, reglages.GetProperty("dureeDuVoteMinutes").GetProperty("valeur").GetInt32());
        Assert.Equal("Europe/Paris", reglages.GetProperty("fuseauHoraire").GetProperty("valeur").GetString());
        Assert.False(reglages.GetProperty("dureeDuVoteMinutes").GetProperty("personnalise").GetBoolean());
        Assert.Equal((false, "Aucune"), await CleAsync(Factory.CreateAdminClient()));
    }

    [Fact]
    public async Task Un_reglage_enregistre_s_applique_tout_de_suite_survit_au_redemarrage_et_revient_a_son_repli()
    {
        var admin = Factory.CreateAdminClient();
        T Options<T>(IServiceProvider services) where T : class => services.GetRequiredService<IOptions<T>>().Value;

        var regles = await ReglerAsync(admin, Corps(false, 6, 90, 5, 2, "America/Montreal", prive: true, artworks: true));

        Assert.Equal(90, regles.GetProperty("fermetureSoireeMinutes").GetProperty("valeur").GetInt32());
        Assert.Equal(180, regles.GetProperty("fermetureSoireeMinutes").GetProperty("repli").GetInt32());
        Assert.True(regles.GetProperty("fermetureSoireeMinutes").GetProperty("personnalise").GetBoolean());
        await using var redemarree = Factory.WithWebHostBuilder(_ => { });
        foreach (var services in new[] { Factory.Services, redemarree.Services })
        {
            Assert.False(Options<RefreshRanksJobOptions>(services).Active);
            Assert.Equal(TimeSpan.FromHours(6), Options<RefreshRanksJobOptions>(services).Intervalle);
            Assert.Equal(TimeSpan.FromMinutes(90), Options<FermetureAutomatiqueSoireeOptions>(services).AutoCloseAfter);
            Assert.Equal(2 * 1024 * 1024, Options<ClipsOptions>(services).MaxFileSizeBytes);
            Assert.Equal("America/Montreal", Options<InstanceOptions>(services).TimeZone);
            Assert.False(Options<InstanceOptions>(services).SitePublic);
            Assert.False(Options<InstanceOptions>(services).FondEnClips);
            Assert.Equal(ThemeDuSite.Noel, Options<InstanceOptions>(services).Theme);
        }

        await ReglerAsync(admin, Corps());

        Assert.True(Options<RefreshRanksJobOptions>(Factory.Services).Active);
        Assert.Equal(TimeSpan.FromHours(3), Options<FermetureAutomatiqueSoireeOptions>(Factory.Services).AutoCloseAfter);
        Assert.Equal(ApiFactory.TailleMaxDesClips, Options<ClipsOptions>(Factory.Services).MaxFileSizeBytes);
        Assert.Equal("Europe/Paris", Options<InstanceOptions>(Factory.Services).TimeZone);
        Assert.True(Options<InstanceOptions>(Factory.Services).SitePublic);
        Assert.True(Options<InstanceOptions>(Factory.Services).FondEnClips);
        Assert.Equal(ThemeDuSite.Aucun, Options<InstanceOptions>(Factory.Services).Theme);
    }

    public static TheoryData<string, object> HorsBornes() => new()
    {
        { "heures", Corps(heures: 0) }, { "heures", Corps(heures: 169) }, { "minutes", Corps(fermeture: 29) },
        { "minutes", Corps(vote: 0) }, { "minutes", Corps(vote: 121) }, { "Mo", Corps(clip: 0) }, { "Mo", Corps(clip: 2049) },
        { "fuseau", Corps(fuseau: "Europe/Nulle-Part") }, { "fuseau", Corps(fuseau: "Romance Standard Time") }, { "fuseau", Corps(fuseau: "") }
    };

    [Theory]
    [MemberData(nameof(HorsBornes))]
    public async Task Une_valeur_hors_bornes_est_refusee_avec_un_message_clair_et_ne_change_rien(string attendu, object corps)
    {
        var admin = Factory.CreateAdminClient();

        var reponse = await admin.PutAsJsonAsync(Route, corps, Ct);

        Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
        Assert.Contains(attendu, (await reponse.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("detail").GetString());
        Assert.False((await admin.GetFromJsonAsync<JsonElement>(Route, Ct)).GetProperty("dureeDuVoteMinutes").GetProperty("personnalise").GetBoolean());
    }

    [Fact]
    public async Task Une_cle_acceptee_par_Riot_est_gardee_chiffree_et_sert_tout_de_suite_sans_jamais_etre_renvoyee()
    {
        var admin = Factory.CreateAdminClient();
        Assert.False((await admin.GetFromJsonAsync<JsonElement>("/admin/riot", Ct)).GetProperty("disponible").GetBoolean());

        var reponse = await ReadJsonAsync(await EnregistrerCleAsync(admin, $"  {Cle} "));

        Assert.Equal([Cle], Factory.Riot.ClesPresentees);
        Assert.DoesNotContain("RGAPI", reponse.GetRawText());
        Assert.Equal((true, "Reglages"), await CleAsync(admin));
        Assert.Equal(Cle, JetonDesAppelsRiot(Factory.Services));
        Assert.True((await admin.GetFromJsonAsync<JsonElement>("/admin/riot", Ct)).GetProperty("disponible").GetBoolean());
        await using (var db = Factory.CreateDbContext())
            Assert.DoesNotContain(Cle, (await db.ReglagesInstance.SingleAsync(Ct)).CleRiot);
        await using var redemarree = Factory.WithWebHostBuilder(_ => { });
        Assert.Equal(Cle, JetonDesAppelsRiot(redemarree.Services));
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized, HttpStatusCode.BadRequest, "refuse")]
    [InlineData(HttpStatusCode.Forbidden, HttpStatusCode.BadRequest, "refuse")]
    [InlineData(HttpStatusCode.InternalServerError, HttpStatusCode.ServiceUnavailable, "pas pu être vérifiée")]
    [InlineData(HttpStatusCode.TooManyRequests, HttpStatusCode.ServiceUnavailable, "pas pu être vérifiée")]
    public async Task Une_cle_que_Riot_ne_confirme_pas_n_est_pas_enregistree(HttpStatusCode riot, HttpStatusCode attendu, string message)
    {
        var admin = Factory.CreateAdminClient();
        Factory.Riot.StatutCompte = riot;

        var reponse = await EnregistrerCleAsync(admin, Cle);

        Assert.Equal(attendu, reponse.StatusCode);
        var detail = (await reponse.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("detail").GetString();
        Assert.Contains(message, detail);
        Assert.DoesNotContain(Cle, detail);
        Assert.Equal((false, "Aucune"), await CleAsync(admin));
    }

    [Theory]
    [InlineData("")]
    [InlineData("pas-une-cle")]
    [InlineData("RGAPI-avec espace")]
    [InlineData("RGAPI-saut\r\nX-Autre: 1")]
    public async Task Une_saisie_qui_n_est_pas_une_cle_Riot_est_refusee_sans_appeler_Riot(string cle)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await EnregistrerCleAsync(Factory.CreateAdminClient(), cle)).StatusCode);
        Assert.Empty(Factory.Riot.Requetes);
    }

    [Fact]
    public async Task La_cle_en_place_peut_etre_verifiee()
    {
        var admin = Factory.CreateAdminClient();
        async Task<string?> Etat() => (await admin.GetFromJsonAsync<JsonElement>($"{Route}/cle-riot/sante", Ct)).GetProperty("etat").GetString();
        Assert.Equal("Absente", await Etat());
        await ReadJsonAsync(await EnregistrerCleAsync(admin, Cle));

        Assert.Equal("Valide", await Etat());
        Factory.Riot.StatutCompte = HttpStatusCode.Forbidden;
        Assert.Equal("Refusee", await Etat());
        Factory.Riot.StatutCompte = HttpStatusCode.InternalServerError;
        Assert.Equal("NonVerifiee", await Etat());
    }

    [Fact]
    public async Task Retirer_la_cle_desactive_l_actualisation_meme_avec_une_variable_que_l_on_peut_reprendre()
    {
        await using var api = Factory.WithWebHostBuilder(b => b.UseSetting("Auth:Riot:ApiKey", "RGAPI-variable"));
        var admin = await ConnecterAdminAsync(api);
        Assert.Equal((true, "Variable"), await CleAsync(admin));
        await ReadJsonAsync(await EnregistrerCleAsync(admin, Cle));

        await ReadJsonAsync(await admin.DeleteAsync($"{Route}/cle-riot", Ct));

        Assert.Equal((false, "Aucune"), await CleAsync(admin));
        Assert.Null(JetonDesAppelsRiot(api.Services));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await admin.PostAsync("/admin/riot/tous", null, Ct)).StatusCode);

        await ReadJsonAsync(await admin.PostAsync($"{Route}/cle-riot/variable", null, Ct));

        Assert.Equal((true, "Variable"), await CleAsync(admin));
        Assert.Equal("RGAPI-variable", JetonDesAppelsRiot(api.Services));
    }

    [Fact]
    public async Task Une_cle_indechiffrable_laisse_l_api_demarrer_sur_la_variable()
    {
        await ReadJsonAsync(await EnregistrerCleAsync(Factory.CreateAdminClient(), Cle));
        await using (var db = Factory.CreateDbContext())
            await db.ReglagesInstance.ExecuteUpdateAsync(s => s.SetProperty(r => r.CleRiot, "illisible").SetProperty(r => r.DureeDuVoteMinutes, 5), Ct);

        await using var redemarree = Factory.WithWebHostBuilder(b => b.UseSetting("Auth:Riot:ApiKey", "RGAPI-variable"));

        Assert.Equal("RGAPI-variable", JetonDesAppelsRiot(redemarree.Services));
        Assert.Equal(TimeSpan.FromMinutes(5), redemarree.Services.GetRequiredService<IOptions<Shameless.Application.Votes.VotesOptions>>().Value.Duree);
    }

    [Fact]
    public async Task Un_administrateur_lit_les_reglages_mais_seul_le_superadministrateur_les_change()
    {
        var administrateur = Factory.CreateSignedInClient("7201");
        await ReadJsonAsync(await Factory.CreateAdminClient().PutAsync("/utilisateurs/7201/administrateur", null, Ct));

        Assert.Equal(HttpStatusCode.OK, (await administrateur.GetAsync(Route, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await administrateur.GetAsync($"{Route}/cle-riot/sante", Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await administrateur.PutAsJsonAsync(Route, Corps(), Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await EnregistrerCleAsync(administrateur, Cle)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await administrateur.DeleteAsync($"{Route}/cle-riot", Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await administrateur.PostAsync($"{Route}/cle-riot/variable", null, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Factory.CreateSignedInClient("7202").GetAsync(Route, Ct)).StatusCode);
    }

    [Fact]
    public async Task Changer_la_duree_du_vote_ne_touche_pas_une_game_deja_finie()
    {
        var admin = Factory.CreateAdminClient();
        var serie = await CreateSerieAsync(admin, format: 3);
        async Task<JsonElement> PourLeBot(int id) => await ReadJsonAsync(await Factory.CreateBotClient().GetAsync($"/bot/games/{id}", Ct));
        async Task<string?> Statut(int id) => (await admin.GetFromJsonAsync<JsonElement>($"/games/{id}/votes", Ct)).GetProperty("statut").GetString();
        var premiere = await PlayGameAsync(admin, serie.SeriesId);
        Assert.Equal(JsonValueKind.Null, (await PourLeBot(premiere)).GetProperty("votesFermentLe").ValueKind);
        await ReadJsonAsync(await admin.PutAsJsonAsync($"/games/{premiere}/result", new { winner = "A" }, Ct));

        await ReglerAsync(admin, Corps(vote: 3));
        var seconde = await PlayAndWinAsync(admin, serie.SeriesId, "B");

        async Task<TimeSpan> Duree(int id)
        {
            var game = await PourLeBot(id);
            return game.GetProperty("votesFermentLe").GetDateTimeOffset() - game.GetProperty("completedAt").GetDateTimeOffset();
        }
        Assert.Equal(TimeSpan.FromMinutes(10), await Duree(premiere));
        Assert.Equal(TimeSpan.FromMinutes(3), await Duree(seconde));
        Factory.Clock.Advance(TimeSpan.FromMinutes(4));
        Assert.Equal("ouverts", await Statut(premiere));
        Assert.Equal("clos", await Statut(seconde));
    }

    [Fact]
    public async Task L_actualisation_automatique_suit_la_cle_l_interrupteur_et_l_intervalle_sans_redemarrer()
    {
        var admin = Factory.CreateAdminClient();
        await CreatePlayerAsync(admin, "Alice");
        Factory.Riot.Requetes.Clear();
        var job = ActivatorUtilities.CreateInstance<RefreshRanksJob>(Factory.Services);
        async Task<bool> Passe()
        {
            Factory.Riot.Requetes.Clear();
            await job.PasserAsync();
            return Factory.Riot.Requetes.Any(c => c.Contains("/lol/league/v4/"));
        }

        Assert.False(await Passe());
        await ReadJsonAsync(await EnregistrerCleAsync(admin, Cle));
        await ReglerAsync(admin, Corps(active: false, heures: 6));
        Assert.False(await Passe());
        await ReglerAsync(admin, Corps(heures: 6));
        Assert.True(await Passe());
        Assert.False(await Passe());
        Factory.Clock.Advance(TimeSpan.FromHours(6));
        Assert.True(await Passe());
    }

    [Fact]
    public async Task Une_valeur_invalide_en_base_laisse_son_repli_en_service_avec_un_log()
    {
        await using (var db = Factory.CreateDbContext())
            await db.ReglagesInstance.ExecuteUpdateAsync(s => s
                .SetProperty(r => r.FuseauHoraire, "Europe/Nulle-Part")
                .SetProperty(r => r.ActualisationHeures, 0)
                .SetProperty(r => r.DureeDuVoteMinutes, 5), Ct);

        await using var redemarree = Factory.WithWebHostBuilder(_ => { });

        Assert.Equal("Europe/Paris", redemarree.Services.GetRequiredService<IOptions<InstanceOptions>>().Value.TimeZone);
        Assert.Equal(TimeSpan.FromHours(24), redemarree.Services.GetRequiredService<IOptions<RefreshRanksJobOptions>>().Value.Intervalle);
        Assert.Equal(TimeSpan.FromMinutes(5), redemarree.Services.GetRequiredService<IOptions<Shameless.Application.Votes.VotesOptions>>().Value.Duree);
        Assert.Contains(redemarree.Services.GetRequiredService<FakeLogCollector>().GetSnapshot(), l => l.Message.Contains("fuseau horaire est inconnu"));
        var lus = await Factory.CreateAdminClient().GetFromJsonAsync<JsonElement>(Route, Ct);
        Assert.Equal("Europe/Paris", lus.GetProperty("fuseauHoraire").GetProperty("valeur").GetString());
        Assert.False(lus.GetProperty("actualisationHeures").GetProperty("personnalise").GetBoolean());
    }

    [Fact]
    public async Task Une_game_terminee_sans_heure_de_fermeture_ferme_ses_votes_dix_minutes_apres_sa_fin()
    {
        var admin = Factory.CreateAdminClient();
        var game = await PlayAndWinAsync(admin, (await CreateSerieAsync(admin, format: 3)).SeriesId, "A");
        await using (var db = Factory.CreateDbContext())
            await db.CustomGames.ExecuteUpdateAsync(s => s.SetProperty(g => g.VotesFermentLe, (DateTime?)null), Ct);
        async Task<JsonElement> Votes() => await admin.GetFromJsonAsync<JsonElement>($"/games/{game}/votes", Ct);

        var pourLeBot = await ReadJsonAsync(await Factory.CreateBotClient().GetAsync($"/bot/games/{game}", Ct));
        Assert.Equal(TimeSpan.FromMinutes(10),
            pourLeBot.GetProperty("votesFermentLe").GetDateTimeOffset() - pourLeBot.GetProperty("completedAt").GetDateTimeOffset());
        Assert.Equal("ouverts", (await Votes()).GetProperty("statut").GetString());
        Factory.Clock.Advance(TimeSpan.FromMinutes(10));
        Assert.Equal("clos", (await Votes()).GetProperty("statut").GetString());
    }

    [Fact]
    public async Task Le_bot_lit_la_taille_maximale_d_un_clip_en_vigueur()
    {
        async Task<long> Limite() =>
            (await ReadJsonAsync(await Factory.CreateBotClient().GetAsync("/bot/sante", Ct))).GetProperty("tailleMaxClipOctets").GetInt64();
        Assert.Equal(ApiFactory.TailleMaxDesClips, await Limite());

        await ReglerAsync(Factory.CreateAdminClient(), Corps(clip: 3));

        Assert.Equal(3 * 1024 * 1024, await Limite());
    }

    /// <summary>La connexion de l'Administrateur sur une autre instance de l'API que celle de la suite.</summary>
    private async Task<HttpClient> ConnecterAdminAsync(Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> api)
    {
        var client = api.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        await TestSession.CompleteLoginAsync(client, Factory.Discord.AddUser(TestSession.AdminDiscordId, "admin", TestSession.GuildId));
        return client;
    }
}

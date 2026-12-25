using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Shameless.Application.BackgroundJobs;
using Shameless.Application.Bot;
using Shameless.Application.Services;
using Shameless.Infrastructure.Integrations.Bot;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>Lier Uchuu par un code depuis Admin > Bot, lire sa santé, le délier (ADR 0024).</summary>
public class LiaisonDuBotTests(ApiFactory factory) : IntegrationTest(factory)
{
    private const string NouvelleAdresse = "https://uchuu.example";

    /// <summary>Le Superadministrateur crée un code ; renvoie le secret qu'il contient, comme Uchuu le lit.</summary>
    private static async Task<string> CreerCodeAsync(HttpClient superadmin) =>
        Decoder((await ReadJsonAsync(await superadmin.PostAsync("/administration/bot/code", null, Ct))).GetProperty("code").GetString()!)
            .GetProperty("code").GetString()!;

    private static JsonElement Decoder(string code)
    {
        Assert.DoesNotContain('=', code);
        var base64 = code.Replace('-', '+').Replace('_', '/');
        return JsonDocument.Parse(Convert.FromBase64String(base64.PadRight((base64.Length + 3) / 4 * 4, '='))).RootElement;
    }

    private Task<HttpResponseMessage> EchangerAsync(string code, string botUrl = NouvelleAdresse) =>
        Factory.CreateAnonymousClient().PostAsJsonAsync("/liaison-bot", new { code, botUrl }, Ct);

    private Task<HttpResponseMessage> SanteAvecLaCleAsync(string cle)
    {
        var bot = Factory.CreateAnonymousClient();
        bot.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", cle);
        return bot.GetAsync("/bot/sante", Ct);
    }

    private static Task<JsonElement> EtatAsync(HttpClient admin) => admin.GetFromJsonAsync<JsonElement>("/administration/bot", Ct);

    private async Task<HttpClient> SimpleAdministrateurAsync()
    {
        var client = Factory.CreateSignedInClient("7101");
        await ReadJsonAsync(await Factory.CreateAdminClient().PutAsync("/utilisateurs/7101/administrateur", null, Ct));
        return client;
    }

    [Fact]
    public async Task Le_code_contient_l_adresse_de_l_api_et_un_secret_valable_dix_minutes()
    {
        var admin = Factory.CreateAdminClient();
        var avant = Factory.Clock.GetUtcNow();

        var reponse = await ReadJsonAsync(await admin.PostAsync("/administration/bot/code", null, Ct));

        var contenu = Decoder(reponse.GetProperty("code").GetString()!);
        Assert.Equal(1, contenu.GetProperty("v").GetInt32());
        Assert.Equal("https://shameless.example/api", contenu.GetProperty("api").GetString());
        Assert.Matches("^[0-9a-f]{64}$", contenu.GetProperty("code").GetString());
        var expireLe = reponse.GetProperty("expireLe").GetDateTimeOffset();
        Assert.InRange(expireLe - avant, TimeSpan.FromMinutes(9.9), TimeSpan.FromMinutes(10));
        // Le même texte : le site s'en sert pour savoir si son code attend toujours.
        Assert.Equal(reponse.GetProperty("expireLe").GetString(), (await EtatAsync(admin)).GetProperty("codeExpireLe").GetString());
    }

    [Fact]
    public async Task L_echange_donne_trois_secrets_neufs_et_les_applique_sans_redemarrer()
    {
        var admin = Factory.CreateAdminClient();
        Assert.Equal("Variables", (await EtatAsync(admin)).GetProperty("source").GetString());

        var secrets = await ReadJsonAsync(await EchangerAsync(await CreerCodeAsync(admin)));

        var valeurs = new[] { "botApiKey", "webhookSecret", "botToApiKey" }.Select(n => secrets.GetProperty(n).GetString()!).ToList();
        Assert.All(valeurs, v => Assert.Matches("^[0-9a-f]{64}$", v));
        Assert.Equal(3, valeurs.Distinct().Count());
        Assert.Equal(TestSession.AllowedOrigin, secrets.GetProperty("webUrl").GetString());

        Assert.Equal("ok", (await ReadJsonAsync(await SanteAvecLaCleAsync(valeurs[2]))).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.Unauthorized, (await SanteAvecLaCleAsync(TestSession.BotKey)).StatusCode);

        await admin.GetAsync("/soirees/open/picker/candidats-vocaux", Ct);
        Assert.Equal($"Bearer {valeurs[0]}", Factory.Bot.Requetes[^1].Authorization);
        await CreateSerieAsync(admin);
        await Factory.Services.GetServices<IHostedService>().OfType<PublicationWebhooksBotJob>().Single().PublierAsync(Ct);
        var webhook = Factory.Bot.Webhooks[0];
        Assert.Equal(BotDiscordClient.Signature(valeurs[1], webhook.Timestamp!, webhook.Body), webhook.Signature);

        var etat = await EtatAsync(admin);
        Assert.Equal("Onglet", etat.GetProperty("source").GetString());
        Assert.Equal(NouvelleAdresse, etat.GetProperty("url").GetString());
        Assert.NotEqual(JsonValueKind.Null, etat.GetProperty("lieeLe").ValueKind);
        Assert.Equal(JsonValueKind.Null, etat.GetProperty("codeExpireLe").ValueKind);
        Assert.All(valeurs, v => Assert.DoesNotContain(v, etat.GetRawText()));
    }

    [Fact]
    public async Task Un_code_faux_expire_remplace_ou_deja_utilise_est_refuse_avec_le_meme_message()
    {
        var admin = Factory.CreateAdminClient();
        var remplace = await CreerCodeAsync(admin);
        var utilise = await CreerCodeAsync(admin);
        var refus = new List<HttpResponseMessage> { await EchangerAsync("inconnu"), await EchangerAsync(remplace) };
        (await EchangerAsync(utilise)).EnsureSuccessStatusCode();
        refus.Add(await EchangerAsync(utilise));
        var expire = await CreerCodeAsync(admin);
        Factory.Clock.Advance(TimeSpan.FromMinutes(10));
        refus.Add(await EchangerAsync(expire));

        var messages = new HashSet<string?>();
        foreach (var reponse in refus)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
            messages.Add((await reponse.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("detail").GetString());
        }
        Assert.False(string.IsNullOrWhiteSpace(Assert.Single(messages)));
        // La liaison réussie n'a pas bougé.
        Assert.Equal("Onglet", (await EtatAsync(Factory.CreateAdminClient())).GetProperty("source").GetString());
    }

    [Fact]
    public async Task Un_code_presente_plusieurs_fois_en_meme_temps_ne_sert_qu_une_fois()
    {
        var code = await CreerCodeAsync(Factory.CreateAdminClient());

        var reponses = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => EchangerAsync(code)));

        var secrets = await ReadJsonAsync(Assert.Single(reponses, r => r.IsSuccessStatusCode));
        Assert.Equal(7, reponses.Count(r => r.StatusCode == HttpStatusCode.Unauthorized));
        (await SanteAvecLaCleAsync(secrets.GetProperty("botToApiKey").GetString()!)).EnsureSuccessStatusCode();
    }

    [Theory]
    [InlineData("")]
    [InlineData("uchuu.example")]
    [InlineData("ftp://uchuu.example")]
    [InlineData("http://uchuu.example")]
    [InlineData("http://8.8.8.8")]
    [InlineData("http://169.254.169.254")]
    [InlineData("http://[::ffff:169.254.169.254]")]
    [InlineData("http://[fe80::1]")]
    [InlineData("http://[fd00:ec2::254]")]
    [InlineData("http://0.0.0.0")]
    [InlineData("https://uchuu.example/chemin")]
    [InlineData("https://uchuu.example?x=1")]
    [InlineData("https://moi:secret@uchuu.example")]
    public async Task Une_adresse_de_bot_qui_n_est_pas_une_origine_https_est_refusee_sans_consommer_le_code(string botUrl)
    {
        var code = await CreerCodeAsync(Factory.CreateAdminClient());

        Assert.Equal(HttpStatusCode.BadRequest, (await EchangerAsync(code, botUrl)).StatusCode);

        (await EchangerAsync(code)).EnsureSuccessStatusCode();
    }

    [Theory]
    [InlineData("http://localhost:8000")]
    [InlineData("http://192.168.1.20:8000")]
    [InlineData("http://uchuu:8000")]
    public async Task Une_adresse_http_est_toleree_sur_un_reseau_prive(string botUrl)
    {
        var admin = Factory.CreateAdminClient();

        (await EchangerAsync(await CreerCodeAsync(admin), botUrl)).EnsureSuccessStatusCode();

        Assert.Equal(botUrl, (await EtatAsync(admin)).GetProperty("url").GetString());
    }

    [Fact]
    public async Task Delier_revient_aux_variables_et_annule_le_code_en_attente()
    {
        var admin = Factory.CreateAdminClient();
        var secrets = await ReadJsonAsync(await EchangerAsync(await CreerCodeAsync(admin)));
        var enAttente = await CreerCodeAsync(admin);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/administration/bot", Ct)).StatusCode);

        var etat = await EtatAsync(admin);
        Assert.Equal("Variables", etat.GetProperty("source").GetString());
        Assert.Equal(FakeBot.Url, etat.GetProperty("url").GetString());
        Assert.Equal(JsonValueKind.Null, etat.GetProperty("lieeLe").ValueKind);
        (await SanteAvecLaCleAsync(TestSession.BotKey)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await SanteAvecLaCleAsync(secrets.GetProperty("botToApiKey").GetString()!)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await EchangerAsync(enAttente)).StatusCode);
    }

    [Fact]
    public async Task La_liaison_est_relue_au_demarrage_et_ses_secrets_sont_chiffres_en_base()
    {
        var secrets = await ReadJsonAsync(await EchangerAsync(await CreerCodeAsync(Factory.CreateAdminClient())));
        var cle = secrets.GetProperty("botToApiKey").GetString()!;
        await using (var db = Factory.CreateDbContext())
            Assert.DoesNotContain(cle, (await db.LiaisonBot.SingleAsync(Ct)).Secrets);

        await using var redemarree = Factory.WithWebHostBuilder(_ => { });
        var bot = redemarree.CreateClient();
        bot.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", cle);

        (await bot.GetAsync("/bot/sante", Ct)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Une_liaison_indechiffrable_laisse_l_api_demarrer_sur_les_variables()
    {
        await EchangerAsync(await CreerCodeAsync(Factory.CreateAdminClient()));
        await using (var db = Factory.CreateDbContext())
            await db.LiaisonBot.ExecuteUpdateAsync(s => s.SetProperty(l => l.Secrets, "illisible"), Ct);

        await using var redemarree = Factory.WithWebHostBuilder(_ => { });
        var bot = redemarree.CreateClient();
        bot.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", TestSession.BotKey);

        (await bot.GetAsync("/bot/sante", Ct)).EnsureSuccessStatusCode();
        Assert.Equal(SourceDeLaLiaison.Variables, redemarree.Services.GetRequiredService<ReglagesDuBot>().Source);
    }

    [Fact]
    public async Task Un_administrateur_lit_l_etat_mais_seul_le_superadministrateur_lie_et_delie()
    {
        var administrateur = await SimpleAdministrateurAsync();
        var joueur = Factory.CreateSignedInClient("7102");

        Assert.Equal(HttpStatusCode.OK, (await administrateur.GetAsync("/administration/bot", Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await administrateur.PostAsync("/administration/bot/code", null, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await administrateur.DeleteAsync("/administration/bot", Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await joueur.GetAsync("/administration/bot", Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await joueur.GetAsync("/administration/bot/sante", Ct)).StatusCode);
    }

    [Fact]
    public async Task La_sante_est_demandee_au_bot_avec_la_cle_et_une_signature_du_corps_vide()
    {
        Factory.Bot.Sante = () => FakeBot.Json("""
            {"discord":{"connected":true,"latency_ms":42},"guild":{"id":"1","name":"Les Potes"},"webhook_signature_ok":true,
             "api":{"ok":false,"error":"HTTP 401"},
             "features":[{"key":"votes","label":"Votes","enabled":true,"channel":{"id":"2","name":"votes"},"ok":true,"problem":null},
                         {"key":"clips","label":"Clips","enabled":true,"channel":null,"ok":false,"problem":"Salon introuvable"}]}
            """);

        var sante = await Factory.CreateAdminClient().GetFromJsonAsync<JsonElement>("/administration/bot/sante", Ct);

        var requete = Assert.Single(Factory.Bot.Requetes);
        Assert.Equal(("GET", "/internal/shameless/health", $"Bearer {FakeBot.ApiKey}"), (requete.Method, requete.Path, requete.Authorization));
        Assert.Empty(requete.Body);
        Assert.Equal(BotDiscordClient.Signature(FakeBot.WebhookSecret, requete.Timestamp!, []), requete.Signature);

        Assert.True(sante.GetProperty("joignable").GetBoolean());
        Assert.True(sante.GetProperty("cleAcceptee").GetBoolean());
        var detail = sante.GetProperty("detail");
        Assert.True(detail.GetProperty("signatureOk").GetBoolean());
        Assert.True(detail.GetProperty("discordConnecte").GetBoolean());
        Assert.Equal(42, detail.GetProperty("discordLatenceMs").GetInt32());
        Assert.Equal("Les Potes", detail.GetProperty("serveur").GetString());
        Assert.False(detail.GetProperty("retourOk").GetBoolean());
        Assert.Equal("HTTP 401", detail.GetProperty("retourErreur").GetString());
        var fonctions = detail.GetProperty("fonctions");
        Assert.Equal("votes", fonctions[0].GetProperty("salon").GetString());
        Assert.Equal("Salon introuvable", fonctions[1].GetProperty("probleme").GetString());
    }

    public static TheoryData<string, bool, bool?> Pannes() => new()
    {
        { "panne", false, null }, { "401", true, false }, { "404", true, null }, { "503", true, null }, { "html", true, null }
    };

    [Theory]
    [MemberData(nameof(Pannes))]
    public async Task Un_bot_en_panne_donne_une_sante_avec_un_probleme_en_clair_et_sans_secret(string panne, bool joignable, bool? cleAcceptee)
    {
        Factory.Bot.Sante = panne switch
        {
            "panne" => FakeBot.Panne(),
            "html" => () => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("<html>", Encoding.UTF8, "text/html") },
            _ => FakeBot.Statut((HttpStatusCode)int.Parse(panne))
        };

        var sante = await Factory.CreateAdminClient().GetFromJsonAsync<JsonElement>("/administration/bot/sante", Ct);

        Assert.Equal(joignable, sante.GetProperty("joignable").GetBoolean());
        Assert.Equal(cleAcceptee, sante.GetProperty("cleAcceptee").Deserialize<bool?>());
        Assert.False(string.IsNullOrWhiteSpace(sante.GetProperty("probleme").GetString()));
        Assert.Equal(JsonValueKind.Null, sante.GetProperty("detail").ValueKind);
        Assert.DoesNotContain(FakeBot.ApiKey, sante.GetRawText());
    }

    [Fact]
    public async Task Sans_adresse_du_site_configuree_les_liens_du_bot_prennent_la_premiere_origine_de_retour()
    {
        await using var api = Factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("Bot:WebUrl", "");
            b.UseSetting("Auth:AllowedReturnOrigins", "https://premiere.example, https://seconde.example");
        });

        Assert.Equal("https://premiere.example",
            api.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<Shameless.Application.Bot.BotOptions>>().Value.WebUrl);
    }
}

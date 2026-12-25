using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>La connexion du Companion avec Discord (ADR 0028) : jeton, lien automatique au Joueur, Série trouvée sans code.</summary>
public class CompteCompanionTests(ApiFactory factory) : IntegrationTest(factory)
{
    private static readonly string Secret = new('s', 43);
    private static readonly string Etat = new('e', 43);
    private static readonly string Defi = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.UTF8.GetBytes(Secret)));

    private static string Page(int port = 50123) => $"/auth/companion?port={port}&defi={Defi}&etat={Etat}";

    private static string BilletDe(HttpResponseMessage reponse) => QueryHelpers.ParseQuery(reponse.Headers.Location!.Query)["billet"].ToString();

    private async Task<HttpResponseMessage> EchangerAsync(string billet, string secret) =>
        await Factory.CreateAnonymousClient().PostAsJsonAsync("/companion/jeton", new { billet, secret }, Ct);

    /// <summary>Le Companion de cet Utilisateur Discord, connecté : aucun cookie, seulement son jeton.</summary>
    private async Task<HttpClient> CompanionAsync(string discordId, string pseudo = "bas")
    {
        var page = await Factory.CreateSignedInClient(discordId, pseudo).GetAsync(Page(), Ct);
        var jeton = (await ReadJsonAsync(await EchangerAsync(BilletDe(page), Secret))).GetProperty("jeton").GetString();
        var companion = Factory.CreateAnonymousClient();
        companion.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", jeton);
        return companion;
    }

    private async Task<JsonElement> MoiAsync(HttpClient companion, string? puuid, bool? lier = null) =>
        await ReadJsonAsync(await companion.PostAsJsonAsync("/companion/moi", new { puuid, lier }, Ct));

    [Fact]
    public async Task Sans_session_la_page_passe_par_discord_puis_rend_un_billet_a_ce_pc_seulement()
    {
        var navigateur = Factory.CreateAnonymousClient();

        var versDiscord = await navigateur.GetAsync(Page(), Ct);

        Assert.Equal(HttpStatusCode.Redirect, versDiscord.StatusCode);
        var adresse = new Uri(new Uri("https://localhost"), versDiscord.Headers.Location!);
        Assert.EndsWith("/auth/discord/login", adresse.AbsolutePath);
        var retour = QueryHelpers.ParseQuery(adresse.Query)["returnUrl"].ToString();
        Assert.EndsWith(Page(), retour);

        var connecte = await Factory.CreateSignedInClient("7001").GetAsync(Page(), Ct);
        Assert.Equal("127.0.0.1", connecte.Headers.Location!.Host);
        Assert.Equal(50123, connecte.Headers.Location.Port);
        Assert.Equal(Etat, QueryHelpers.ParseQuery(connecte.Headers.Location.Query)["etat"].ToString());
    }

    [Theory]
    [InlineData("/auth/companion")]
    [InlineData("/auth/companion?port=80&defi=x&etat=y")]
    public async Task Une_page_ouverte_a_la_main_est_refusee(string url) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await Factory.CreateSignedInClient().GetAsync(url, Ct)).StatusCode);

    [Fact]
    public async Task Un_billet_ne_vaut_rien_sans_le_secret_et_un_faux_jeton_est_refuse()
    {
        var billet = BilletDe(await Factory.CreateSignedInClient("7001").GetAsync(Page(), Ct));

        Assert.Equal(HttpStatusCode.Unauthorized, (await EchangerAsync(billet, new string('x', 43))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await EchangerAsync("n'importe quoi", Secret)).StatusCode);

        // Le billet lui-même n'est pas un jeton.
        var intrus = Factory.CreateAnonymousClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await intrus.PostAsJsonAsync("/companion/moi", new { }, Ct)).StatusCode);
        intrus.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", billet);
        Assert.Equal(HttpStatusCode.Unauthorized, (await intrus.PostAsJsonAsync("/companion/moi", new { }, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await intrus.DeleteAsync("/companion/moi/lien", Ct)).StatusCode);
    }

    [Fact]
    public async Task Le_companion_lie_le_joueur_du_compte_lol_puis_donne_le_code_de_sa_serie()
    {
        var organisateur = Factory.CreateSignedInClient();
        var basile = await CreatePlayerAsync(organisateur, "Basile");
        var companion = await CompanionAsync("7001");

        var ferme = await MoiAsync(companion, null);
        Assert.Equal("Aucun", ferme.GetProperty("lien").GetString());
        Assert.Equal("bas", ferme.GetProperty("pseudo").GetString());

        var premier = await MoiAsync(companion, "puuid-Basile#EUW");
        Assert.Equal("VientDEtreLie", premier.GetProperty("lien").GetString());
        Assert.Equal("Basile", premier.GetProperty("joueur").GetString());
        Assert.Equal(JsonValueKind.Null, premier.GetProperty("code").ValueKind);
        await using (var db = Factory.CreateDbContext())
            Assert.Equal(basile, db.Users.Single(u => u.DiscordId == 7001).PlayerId);
        Assert.Equal("Lie", (await MoiAsync(companion, "puuid-Basile#EUW")).GetProperty("lien").GetString());
    }

    [Fact]
    public async Task La_serie_se_trouve_par_le_compte_ouvert_ou_par_le_joueur_lie_et_cesse_avec_elle()
    {
        var organisateur = Factory.CreateSignedInClient();
        var serie = await CreateSerieAsync(organisateur, format: 1);
        var code = await CodeCompanionAsync(organisateur, serie.SeriesId);
        var companion = await CompanionAsync("7001");

        // Pas lié (il a refusé), mais c'est bien ce compte qui joue : PC prêté.
        Assert.Equal(code, (await MoiAsync(companion, "puuid-A1#EUW", lier: false)).GetProperty("code").GetString());
        await MoiAsync(companion, "puuid-A1#EUW");
        // Lié, sur un second compte que Shameless ne connaît pas.
        Assert.Equal(code, (await MoiAsync(companion, "puuid-inconnu")).GetProperty("code").GetString());

        await PlayAndWinAsync(organisateur, serie.SeriesId, "A");
        Assert.Equal(JsonValueKind.Null, (await MoiAsync(companion, "puuid-A1#EUW")).GetProperty("code").ValueKind);
    }

    [Fact]
    public async Task Un_joueur_qui_a_deja_un_discord_demande_une_confirmation()
    {
        var organisateur = Factory.CreateSignedInClient();
        var gaspard = await CreatePlayerAsync(organisateur, "Gaspard");
        await LierADiscordAsync(gaspard, "8001");
        var companion = await CompanionAsync("7001");

        var demande = await MoiAsync(companion, "puuid-Gaspard#EUW");
        Assert.Equal("AConfirmer", demande.GetProperty("lien").GetString());
        Assert.Equal("Gaspard", demande.GetProperty("joueur").GetString());

        Assert.Equal("VientDEtreLie", (await MoiAsync(companion, "puuid-Gaspard#EUW", lier: true)).GetProperty("lien").GetString());
    }

    [Fact]
    public async Task Ce_n_est_pas_moi_retire_le_lien_et_le_refus_est_respecte()
    {
        await CreatePlayerAsync(Factory.CreateSignedInClient(), "Basile");
        var companion = await CompanionAsync("7001");
        await MoiAsync(companion, "puuid-Basile#EUW");

        Assert.Equal(HttpStatusCode.NoContent, (await companion.DeleteAsync("/companion/moi/lien", Ct)).StatusCode);

        var apres = await MoiAsync(companion, "puuid-Basile#EUW", lier: false);
        Assert.Equal("Aucun", apres.GetProperty("lien").GetString());
        Assert.Equal(JsonValueKind.Null, apres.GetProperty("joueur").ValueKind);
    }
}

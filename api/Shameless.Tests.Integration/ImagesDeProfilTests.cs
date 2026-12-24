using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Shameless.Application.Interfaces;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>Un Utilisateur choisit sa photo et sa bannière ; elles s'affichent partout pour son Joueur, et un Administrateur peut les retirer.</summary>
public class ImagesDeProfilTests(ApiFactory factory) : IntegrationTest(factory)
{
    private const string PhotoDiscord = "https://cdn.discordapp.com/avatars/6003/photo1.png";
    private const string BanniereDiscord = "https://cdn.discordapp.com/banners/6003/ban1.png";
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3];

    private async Task<(HttpClient Client, int PlayerId)> UtilisateurLieAsync(int? icone = null)
    {
        var client = Factory.CreateAnonymousClient();
        await TestSession.CompleteLoginAsync(client, Factory.Discord.AddProfile("6003", "lou", "photo1", "ban1", null, TestSession.GuildId));
        Factory.Riot.AddAccount("Lou#EUW", "GOLD", "I", icone: icone);
        var id = (await ReadJsonAsync(await client.PostAsJsonAsync("/players", new { prenom = "Lou", riotId = "Lou#EUW" }, Ct))).GetProperty("id").GetInt32();
        await ReadJsonAsync(await client.PostAsJsonAsync("/players/link", new { playerId = id }, Ct));
        return (client, id);
    }

    private async Task ChoisirAsync(HttpClient client, string partie, object choix) =>
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync($"/profil/images/{partie}", choix, Ct)).StatusCode);

    private async Task<(string? Photo, string? Banniere)> DuJoueurAsync(HttpClient client, int id)
    {
        var joueur = await client.GetFromJsonAsync<JsonElement>($"/players/{id}", Ct);
        return (joueur.GetProperty("avatarUrl").GetString(), joueur.GetProperty("banniereUrl").GetString());
    }

    [Fact]
    public async Task Sans_choix_ni_icone_Riot_la_photo_est_celle_de_Discord_et_la_banniere_reste_au_champion()
    {
        var (client, id) = await UtilisateurLieAsync();

        Assert.Equal((PhotoDiscord, null), await DuJoueurAsync(client, id));
    }

    [Fact]
    public async Task L_icone_Riot_est_la_photo_de_depart_et_suit_le_compte_a_chaque_actualisation()
    {
        var (client, id) = await UtilisateurLieAsync(icone: 4568);
        Assert.EndsWith("/profile-icons/4568.jpg", (await DuJoueurAsync(client, id)).Photo);
        var moi = await client.GetFromJsonAsync<JsonElement>("/auth/me", Ct);
        Assert.EndsWith("/profile-icons/4568.jpg", moi.GetProperty("avatarUrl").GetString());
        Assert.EndsWith("/profile-icons/4568.jpg", moi.GetProperty("iconeRiotUrl").GetString());

        Factory.Riot.AddAccount("Lou#EUW", "GOLD", "I", icone: 29);
        await ActualiserAsync(id);
        Assert.EndsWith("/profile-icons/29.jpg", (await DuJoueurAsync(client, id)).Photo);

        // Riot ne donne plus l'icône : l'ancienne reste.
        Factory.Riot.AddAccount("Lou#EUW", "GOLD", "I");
        await ActualiserAsync(id);
        Assert.EndsWith("/profile-icons/29.jpg", (await DuJoueurAsync(client, id)).Photo);
    }

    [Fact]
    public async Task On_prefere_Discord_a_l_icone_Riot_puis_on_y_revient_mais_Riot_n_a_pas_de_banniere()
    {
        var (client, id) = await UtilisateurLieAsync(icone: 4568);

        await ChoisirAsync(client, "Photo", new { source = "Discord" });
        Assert.Equal(PhotoDiscord, (await DuJoueurAsync(client, id)).Photo);

        await ChoisirAsync(client, "Photo", new { source = "Riot" });
        Assert.EndsWith("/profile-icons/4568.jpg", (await DuJoueurAsync(client, id)).Photo);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/profil/images/Banniere", new { source = "Riot" }, Ct)).StatusCode);
    }

    private async Task ActualiserAsync(int id)
    {
        using var scope = Factory.Services.CreateScope();
        Assert.Empty((await scope.ServiceProvider.GetRequiredService<IPlayerService>().RefreshRiotAsync(id))!.Echecs);
    }

    [Fact]
    public async Task Un_champion_et_son_skin_remplacent_la_photo_et_la_banniere_meme_apres_une_reconnexion()
    {
        var (client, id) = await UtilisateurLieAsync();

        await ChoisirAsync(client, "Photo", new { source = "Champion", championId = "LeeSin", skin = 3 });
        await ChoisirAsync(client, "Banniere", new { source = "Champion", championId = "Jinx" });
        await TestSession.CompleteLoginAsync(client, Factory.Discord.AddProfile("6003", "lou", "photo2", "ban1", null, TestSession.GuildId));

        Assert.Equal(("https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/LeeSin_3.jpg",
            "https://ddragon.leagueoflegends.com/cdn/img/champion/centered/Jinx_0.jpg"), await DuJoueurAsync(client, id));
        var moi = await client.GetFromJsonAsync<JsonElement>("/auth/me", Ct);
        Assert.Equal("https://cdn.discordapp.com/avatars/6003/photo2.png", moi.GetProperty("discordAvatarUrl").GetString());
        Assert.EndsWith("/tiles/LeeSin_3.jpg", moi.GetProperty("avatarUrl").GetString());
    }

    [Fact]
    public async Task Revenir_a_Discord_rend_sa_photo_et_montre_sa_banniere()
    {
        var (client, id) = await UtilisateurLieAsync();
        await ChoisirAsync(client, "Photo", new { source = "Champion", championId = "LeeSin" });

        await ChoisirAsync(client, "Photo", new { source = "Discord" });
        await ChoisirAsync(client, "Banniere", new { source = "Discord" });

        Assert.Equal((PhotoDiscord, BanniereDiscord), await DuJoueurAsync(client, id));
    }

    [Fact]
    public async Task Une_image_envoyee_se_lit_sans_session_et_la_suivante_la_remplace()
    {
        var (client, id) = await UtilisateurLieAsync();
        var visiteur = Factory.CreateAnonymousClient();

        await ChoisirAsync(client, "Photo", new { source = "Image", image = Jpeg });
        var premiere = (await DuJoueurAsync(client, id)).Photo!;
        Assert.StartsWith("/api/profil/images/", premiere);
        var lue = await visiteur.GetAsync(premiere["/api".Length..], Ct);
        Assert.Equal("image/jpeg", lue.Content.Headers.ContentType!.MediaType);
        Assert.Equal("nosniff", lue.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal(Jpeg, await lue.Content.ReadAsByteArrayAsync(Ct));

        await ChoisirAsync(client, "Photo", new { source = "Image", image = Jpeg });

        Assert.NotEqual(premiere, (await DuJoueurAsync(client, id)).Photo);
        await AssertRefusAsync(await visiteur.GetAsync(premiere["/api".Length..], Ct), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Un_choix_invalide_est_refuse_et_ne_change_rien()
    {
        var (client, id) = await UtilisateurLieAsync();
        byte[] tropLourde = [.. Jpeg, .. new byte[2 * 1024 * 1024]];

        foreach (var choix in new object[]
        {
            new { source = "Champion", championId = "../../x" }, new { source = "Champion", championId = "LeeSin", skin = -1 },
            new { source = "Champion" }, new { source = "Image", image = "<svg/>"u8.ToArray() }, new { source = "Image" },
            new { source = "Image", image = tropLourde },
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/profil/images/Photo", choix, Ct)).StatusCode);

        Assert.Equal(PhotoDiscord, (await DuJoueurAsync(client, id)).Photo);
    }

    [Fact]
    public async Task Sans_session_on_ne_choisit_rien_et_seul_un_Administrateur_retire()
    {
        var (client, id) = await UtilisateurLieAsync();
        await ChoisirAsync(client, "Photo", new { source = "Image", image = Jpeg });
        await ChoisirAsync(client, "Banniere", new { source = "Champion", championId = "Jinx" });

        Assert.Equal(HttpStatusCode.Unauthorized, (await Factory.CreateAnonymousClient()
            .PutAsJsonAsync("/profil/images/Photo", new { source = "Discord" }, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync("/utilisateurs/6003/images", Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Factory.CreateAdminClient().DeleteAsync("/utilisateurs/6003/images", Ct)).StatusCode);

        Assert.Equal((PhotoDiscord, null), await DuJoueurAsync(client, id));
    }
}

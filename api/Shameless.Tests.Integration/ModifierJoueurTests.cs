using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Shameless.Application.Interfaces;
using Shameless.Tests.Integration.Infrastructure;

namespace Shameless.Tests.Integration;

/// <summary>Un Administrateur modifie la fiche d'un Joueur : prénom, Compte Riot et Comptes Discord liés.</summary>
public class ModifierJoueurTests(ApiFactory factory) : IntegrationTest(factory)
{
    private Task<HttpResponseMessage> ModifierAsync(HttpClient client, int id, string prenom, string riotId) =>
        client.PutAsJsonAsync($"/players/{id}", new { prenom, riotId }, Ct);

    private async Task<string?> PuuidAsync(int id)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        return (await scope.ServiceProvider.GetRequiredService<IPlayerRepository>().GetDtoByIdAsync(id))?.Puuid;
    }

    private async Task<HttpClient> ConnecterAsync(string discordId)
    {
        var client = Factory.CreateAnonymousClient();
        await TestSession.CompleteLoginAsync(client, Factory.Discord.AddProfile(discordId, $"pseudo{discordId}", null, null, null, TestSession.GuildId));
        return client;
    }

    private async Task<int?> JoueurDeAsync(HttpClient admin, string discordId)
    {
        var liste = await admin.GetFromJsonAsync<JsonElement>("/utilisateurs", Ct);
        var joueur = liste.EnumerateArray().Single(u => u.GetProperty("discordUserId").GetString() == discordId).GetProperty("playerId");
        return joueur.ValueKind == JsonValueKind.Null ? null : joueur.GetInt32();
    }

    [Fact]
    public async Task Changer_le_prenom_seul_n_interroge_pas_riot()
    {
        var admin = Factory.CreateAdminClient();
        var id = await CreatePlayerAsync(admin, "Alice");
        var puuid = await PuuidAsync(id);
        Factory.Riot.Requetes.Clear();

        var joueur = await ReadJsonAsync(await ModifierAsync(admin, id, "  Alix ", "Alice#EUW"));

        Assert.Equal("Alix", joueur.GetProperty("prenom").GetString());
        Assert.Equal(puuid, await PuuidAsync(id));
        Assert.Empty(Factory.Riot.Requetes);
    }

    [Fact]
    public async Task Un_autre_compte_riot_remplace_le_puuid_et_relit_les_rangs_sans_toucher_au_cost()
    {
        Factory.CleRiotConfiguree = true;
        var admin = Factory.CreateAdminClient();
        var id = await CreatePlayerAsync(admin, "Alice", "GOLD", "II");
        var avant = await ReadJsonAsync(await admin.GetAsync($"/players/{id}", Ct));
        var ancien = await PuuidAsync(id);
        Factory.Riot.AddAccount("Smurf#EUW", "MASTER", null, lp: 150, mainRole: "JUNGLE");

        var joueur = await ReadJsonAsync(await ModifierAsync(admin, id, "Alice", "Smurf#EUW"));

        Assert.Equal("Smurf#EUW", joueur.GetProperty("riotId").GetString());
        Assert.Equal("MASTER", joueur.GetProperty("rankTier").GetString());
        Assert.Equal("JUNGLE", joueur.GetProperty("mainRole").GetString());
        Assert.Equal(avant.GetProperty("currentCost").GetDecimal(), joueur.GetProperty("currentCost").GetDecimal());
        Assert.NotEqual(ancien, await PuuidAsync(id));
    }

    [Fact]
    public async Task Un_compte_riot_introuvable_mal_ecrit_ou_deja_pris_ne_change_rien()
    {
        var admin = Factory.CreateAdminClient();
        var id = await CreatePlayerAsync(admin, "Alice");
        await CreatePlayerAsync(admin, "Bob");

        await AssertRefusAsync(await ModifierAsync(admin, id, "Alix", "Personne#EUW"), HttpStatusCode.BadRequest);
        await AssertRefusAsync(await ModifierAsync(admin, id, "Alix", "SansTag"), HttpStatusCode.BadRequest);
        await AssertRefusAsync(await ModifierAsync(admin, id, "Alix", "Bob#EUW"), HttpStatusCode.Conflict);
        Assert.Equal(HttpStatusCode.BadRequest, (await ModifierAsync(admin, id, " ", "Alice#EUW")).StatusCode);
        await AssertRefusAsync(await ModifierAsync(admin, 9999, "Alix", "Alice#EUW"), HttpStatusCode.NotFound);

        var joueur = await ReadJsonAsync(await admin.GetAsync($"/players/{id}", Ct));
        Assert.Equal("Alice", joueur.GetProperty("prenom").GetString());
        Assert.Equal("Alice#EUW", joueur.GetProperty("riotId").GetString());
    }

    [Fact]
    public async Task Un_administrateur_lie_puis_delie_un_compte_discord()
    {
        var admin = Factory.CreateAdminClient();
        var alice = await CreatePlayerAsync(admin, "Alice");
        var bob = await CreatePlayerAsync(admin, "Bob");
        await ConnecterAsync("8001");

        await ReadJsonAsync(await admin.PutAsync($"/players/{alice}/discords/8001", null, Ct));
        Assert.Equal(alice, await JoueurDeAsync(admin, "8001"));

        await AssertRefusAsync(await admin.PutAsync($"/players/{bob}/discords/8001", null, Ct), HttpStatusCode.Conflict);
        await AssertRefusAsync(await admin.DeleteAsync($"/players/{bob}/discords/8001", Ct), HttpStatusCode.NotFound);
        Assert.Equal(alice, await JoueurDeAsync(admin, "8001"));

        await ReadJsonAsync(await admin.DeleteAsync($"/players/{alice}/discords/8001", Ct));
        Assert.Null(await JoueurDeAsync(admin, "8001"));
    }

    [Fact]
    public async Task Lier_refuse_un_compte_discord_inconnu_ou_invalide()
    {
        var admin = Factory.CreateAdminClient();
        var id = await CreatePlayerAsync(admin, "Alice");

        await AssertRefusAsync(await admin.PutAsync($"/players/{id}/discords/8999", null, Ct), HttpStatusCode.NotFound);
        await AssertRefusAsync(await admin.PutAsync($"/players/{id}/discords/abc", null, Ct), HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Un_utilisateur_simple_ne_modifie_personne()
    {
        var id = await CreatePlayerAsync(Factory.CreateAdminClient(), "Alice");
        var simple = await ConnecterAsync("8001");

        Assert.Equal(HttpStatusCode.Forbidden, (await ModifierAsync(simple, id, "Pirate", "Alice#EUW")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await simple.PutAsync($"/players/{id}/discords/8001", null, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await simple.DeleteAsync($"/players/{id}/discords/8001", Ct)).StatusCode);
    }
}

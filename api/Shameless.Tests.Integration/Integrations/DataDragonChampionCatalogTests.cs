using System.Net;
using System.Text;
using Microsoft.Extensions.Time.Testing;
using Shameless.Application.Interfaces;
using Shameless.Infrastructure.Integrations.DataDragon;

namespace Shameless.Tests.Integration.Integrations;

/// <summary>Le catalogue Data Dragon face à un Data Dragon simulé : toute panne rend le catalogue indisponible.</summary>
public class DataDragonChampionCatalogTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private const string Versions = """["15.1.1"]""";
    private const string Champions = """{"data":{"Ahri":{"id":"Ahri","key":"103","name":"Ahri","image":{"full":"Ahri.png"}}}}""";

    private const string OpggPath = "/api/global/champions/ranked";

    // Ahri (103) mid ; Teemo (17) top et support ; Zyra (143) absent d'OP.GG.
    private const string Opgg = """
        {"data":[
          {"id":103,"positions":[{"name":"MID","stats":{"role_rate":0.98}}]},
          {"id":17,"positions":[{"name":"TOP"},{"name":"SUPPORT"}]},
          {"id":222,"positions":[{"name":"ADC"}]},
          {"id":64,"positions":[{"name":"JUNGLE"}]}]}
        """;
    private const string ChampionsVoies = """
        {"data":{
          "Ahri":{"id":"Ahri","key":"103","name":"Ahri","image":{"full":"Ahri.png"}},
          "Jinx":{"id":"Jinx","key":"222","name":"Jinx","image":{"full":"Jinx.png"}},
          "LeeSin":{"id":"LeeSin","key":"64","name":"Lee Sin","image":{"full":"LeeSin.png"}},
          "Teemo":{"id":"Teemo","key":"17","name":"Teemo","image":{"full":"Teemo.png"}},
          "Zyra":{"id":"Zyra","key":"143","name":"Zyra","image":{"full":"Zyra.png"}}}}
        """;

    private static HttpResponseMessage DataDragon(string chemin, Func<HttpResponseMessage> opgg) =>
        chemin == OpggPath
            ? opgg()
            : Json(chemin.EndsWith("versions.json") ? Versions : ChampionsVoies);

    [Fact]
    public async Task Les_voies_viennent_d_opgg_et_sont_nommees_comme_dans_le_client()
    {
        var catalogue = Catalogue(chemin => DataDragon(chemin, () => Json(Opgg)));

        var champions = (await catalogue.GetAllAsync(Ct)).ToDictionary(c => c.Id);

        Assert.Equal(["mid"], champions["Ahri"].Voies);
        Assert.Equal(["top", "support"], champions["Teemo"].Voies);
        Assert.Equal(["adc"], champions["Jinx"].Voies);
        Assert.Equal(["jungle"], champions["LeeSin"].Voies);
    }

    [Fact]
    public async Task Un_champion_absent_d_opgg_n_a_aucune_voie()
    {
        var catalogue = Catalogue(chemin => DataDragon(chemin, () => Json(Opgg)));

        var zyra = (await catalogue.GetAllAsync(Ct)).Single(c => c.Id == "Zyra");

        Assert.Empty(zyra.Voies);
    }

    [Theory]
    [InlineData("erreur http")]
    [InlineData("json invalide")]
    public async Task Une_panne_d_opgg_laisse_le_catalogue_sans_voies(string panne)
    {
        var catalogue = Catalogue(chemin => DataDragon(chemin, () => panne == "erreur http"
            ? new HttpResponseMessage(HttpStatusCode.BadGateway)
            : Json("{pas du json")));

        var champions = await catalogue.GetAllAsync(Ct);

        Assert.Equal(5, champions.Count);
        Assert.All(champions, c => Assert.Empty(c.Voies));
    }

    private static DataDragonChampionCatalog Catalogue(Func<string, HttpResponseMessage> repondre) =>
        new(new FakeHttpClientFactory(new Repondeur(repondre)), TimeProvider.System);

    private static HttpResponseMessage Json(string json) =>
        new(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task Le_catalogue_lit_les_champions_de_la_derniere_version()
    {
        var catalogue = Catalogue(chemin => Json(chemin.EndsWith("versions.json") ? Versions : Champions));

        var champions = await catalogue.GetAllAsync(Ct);

        var ahri = Assert.Single(champions);
        Assert.Empty(ahri.Voies);
        Assert.Equal("https://ddragon.test/cdn/15.1.1/img/champion/Ahri.png", ahri.ImageUrl);
    }

    public static TheoryData<string> Pannes => ["erreur http", "json invalide", "aucune version", "aucun champion"];

    [Theory]
    [MemberData(nameof(Pannes))]
    public async Task Une_panne_de_data_dragon_rend_le_catalogue_indisponible(string panne)
    {
        var catalogue = Catalogue(chemin => panne switch
        {
            "erreur http" => new HttpResponseMessage(HttpStatusCode.InternalServerError),
            "json invalide" => Json("{pas du json"),
            "aucune version" => Json("[]"),
            _ => Json(chemin.EndsWith("versions.json") ? Versions : """{"data":{}}""")
        });

        await Assert.ThrowsAsync<CatalogueIndisponibleException>(() => catalogue.GetAllAsync(Ct));
    }

    [Fact]
    public async Task Un_catalogue_perime_est_servi_sans_attendre_opgg_puis_relu_en_fond()
    {
        var clock = new FakeTimeProvider();
        var opgg = Task.FromResult(Json(Opgg));
        var appels = 0;
        var catalogue = new DataDragonChampionCatalog(new FakeHttpClientFactory(new RepondeurLent(chemin =>
        {
            if (chemin != OpggPath) return Task.FromResult(DataDragon(chemin, () => Json(Opgg)));
            appels++;
            return opgg;
        })), clock);
        await catalogue.GetAllAsync(Ct);

        var lent = new TaskCompletionSource<HttpResponseMessage>();
        opgg = lent.Task;
        clock.Advance(TimeSpan.FromHours(7));

        // OP.GG ne répond pas : deux bans passent quand même, et un seul rafraîchissement part.
        for (var i = 0; i < 2; i++)
        {
            var perime = await catalogue.GetAllAsync(Ct).WaitAsync(TimeSpan.FromSeconds(5), Ct);
            Assert.Equal(["mid"], perime.Single(c => c.Id == "Ahri").Voies);
        }

        lent.SetResult(Json("""{"data":[{"id":103,"positions":[{"name":"TOP"}]}]}"""));
        IReadOnlyList<string> voies = [];
        for (var i = 0; i < 200 && !voies.SequenceEqual(["top"]); i++)
        {
            await Task.Delay(10, Ct);
            voies = (await catalogue.GetAllAsync(Ct)).Single(c => c.Id == "Ahri").Voies;
        }
        Assert.Equal(["top"], voies);
        Assert.Equal(2, appels);
    }

    [Fact]
    public async Task Une_panne_de_data_dragon_garde_le_catalogue_deja_lu()
    {
        var clock = new FakeTimeProvider();
        var enPanne = false;
        var catalogue = new DataDragonChampionCatalog(new FakeHttpClientFactory(new Repondeur(chemin =>
            enPanne ? new HttpResponseMessage(HttpStatusCode.InternalServerError) : DataDragon(chemin, () => Json(Opgg)))), clock);
        await catalogue.GetAllAsync(Ct);

        enPanne = true;
        clock.Advance(TimeSpan.FromHours(7));

        Assert.Equal(5, (await catalogue.GetAllAsync(Ct)).Count);
        Assert.Equal(5, (await catalogue.GetAllAsync(Ct)).Count);
    }

    private sealed class RepondeurLent(Func<string, Task<HttpResponseMessage>> repondre) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            repondre(request.RequestUri!.AbsolutePath);
    }

    private sealed class Repondeur(Func<string, HttpResponseMessage> repondre) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(repondre(request.RequestUri!.AbsolutePath));
    }

    private sealed class FakeHttpClientFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) =>
            new(handler, disposeHandler: false) { BaseAddress = new Uri("https://ddragon.test/") };
    }
}

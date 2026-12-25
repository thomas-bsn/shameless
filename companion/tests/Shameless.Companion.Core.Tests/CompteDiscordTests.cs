using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;

namespace Shameless.Companion.Core.Tests;

// Seam : CompteDiscord, avec un faux navigateur (un vrai HttpClient vers la boucle locale) et une API simulée au niveau HTTP.
public class CompteDiscordTests
{
    private const string Url = "https://shameless.example/api";
    private const string Moi = """{"pseudo":"bas","joueur":"Basile","lien":"Lie","code":"CODE-1"}""";
    private static readonly CancellationToken Ct = TestContext.Current.CancellationToken;

    private readonly SessionEnMemoire _session = new();
    private readonly ClientLolSimule _client = new();
    private readonly ApiSimulee _api = new();
    private readonly JournalEnMemoire _journal = new();

    private CompteDiscord Compte() => new(_session, _api.Client(), _client, _journal, TimeSpan.FromMilliseconds(40));

    private static Dictionary<string, string> Parametres(string url) =>
        new Uri(url).Query.TrimStart('?').Split('&').Select(p => p.Split('=')).ToDictionary(p => p[0], p => p[1]);

    private static async Task<HttpStatusCode> VisiterAsync(string port, string chemin)
    {
        using var navigateur = new HttpClient();
        using var reponse = await navigateur.GetAsync($"http://127.0.0.1:{port}{chemin}", Ct);
        return reponse.StatusCode;
    }

    /// <summary>Fait tourner la boucle jusqu'à la première réponse affichée.</summary>
    private async Task<CompteDuCompanion> PremiereReponseAsync(CompteDiscord compte)
    {
        var recu = new TaskCompletionSource<CompteDuCompanion>();
        compte.Lu += lu => recu.TrySetResult(lu);
        using var arret = CancellationTokenSource.CreateLinkedTokenSource(Ct);
        var boucle = compte.ExecuterAsync(arret.Token);
        var lu = await recu.Task.WaitAsync(TimeSpan.FromSeconds(10), Ct);
        await arret.CancelAsync();
        await boucle;
        return lu;
    }

    [Fact]
    public async Task Le_retour_du_navigateur_connecte_l_app_et_les_autres_visites_n_y_changent_rien()
    {
        _api.Repond("POST", "/api/companion/jeton", HttpStatusCode.OK, """{"jeton":"JETON"}""");
        var visites = new ConcurrentQueue<HttpStatusCode>();
        Task navigateur = Task.CompletedTask;

        var connecte = await Compte().ConnecterAsync(Url + "/", url =>
        {
            Assert.StartsWith(Url + "/auth/companion?", url);
            var p = Parametres(url);
            navigateur = Task.Run(async () =>
            {
                visites.Enqueue(await VisiterAsync(p["port"], "/favicon.ico"));
                visites.Enqueue(await VisiterAsync(p["port"], "/?etat=un-autre&billet=VOLE"));
                visites.Enqueue(await VisiterAsync(p["port"], $"/?etat={p["etat"]}&billet=BILLET%2B1"));
            }, Ct);
        }, Ct);
        await navigateur;

        Assert.True(connecte);
        Assert.Equal([HttpStatusCode.NotFound, HttpStatusCode.NotFound, HttpStatusCode.OK], visites);
        Assert.Equal(new SessionDiscord(Url, "JETON"), _session.Lire());
        var echange = JsonDocument.Parse(Assert.Single(_api.Requetes).Corps).RootElement;
        Assert.Equal("BILLET+1", echange.GetProperty("billet").GetString());
        Assert.Equal(43, echange.GetProperty("secret").GetString()!.Length);
    }

    [Fact]
    public async Task Un_echange_refuse_ne_connecte_pas()
    {
        _api.Repond("POST", "/api/companion/jeton", HttpStatusCode.Unauthorized, "{}");

        Assert.False(await Compte().ConnecterAsync(Url, url =>
        {
            var p = Parametres(url);
            _ = VisiterAsync(p["port"], $"/?etat={p["etat"]}&billet=B");
        }, Ct));

        Assert.Null(_session.Lire());
    }

    [Fact]
    public async Task Annuler_arrete_l_attente_du_navigateur()
    {
        using var annulation = new CancellationTokenSource();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Compte().ConnecterAsync(Url, _ => annulation.Cancel(), annulation.Token));

        Assert.Null(_session.Lire());
    }

    [Fact]
    public async Task La_boucle_envoie_le_compte_LoL_et_rend_la_Serie()
    {
        _session.Ecrire(new SessionDiscord(Url, "JETON"));
        _client.Reponses["/lol-summoner/v1/current-summoner"] = [new(200, """{"puuid":"puuid-bas"}""")];
        _api.Repond("POST", "/api/companion/moi", HttpStatusCode.OK, Moi);
        var compte = Compte();
        compte.ClientDetecte(true);

        var lu = await PremiereReponseAsync(compte);

        Assert.Equal(new CompteDuCompanion("bas", "Basile", "Lie", "CODE-1"), lu);
        Assert.False(compte.SansSerie);
        var corps = JsonDocument.Parse(_api.Requetes[0].Corps).RootElement;
        Assert.Equal("puuid-bas", corps.GetProperty("puuid").GetString());
        Assert.Equal(JsonValueKind.Null, corps.GetProperty("lier").ValueKind);
    }

    [Fact]
    public async Task Sans_Serie_en_cours_l_app_le_sait_et_l_oublie_si_le_site_ne_repond_plus()
    {
        _session.Ecrire(new SessionDiscord(Url, "JETON"));
        _api.Repond("POST", "/api/companion/moi", HttpStatusCode.OK, """{"pseudo":"bas","joueur":null,"lien":"Aucun","code":null}""");
        var compte = Compte();
        Assert.False(compte.SansSerie);

        await PremiereReponseAsync(compte);
        Assert.True(compte.SansSerie);

        _api.Coupee = true;
        await compte.ConfirmerAsync(Ct);
        Assert.False(compte.SansSerie);
        Assert.NotNull(_session.Lire());
    }

    [Fact]
    public async Task Ce_n_est_pas_moi_retire_le_lien_et_n_en_demande_plus_meme_apres_un_echec_du_site()
    {
        _session.Ecrire(new SessionDiscord(Url, "JETON"));
        _api.Repond("DELETE", "/api/companion/moi/lien", HttpStatusCode.InternalServerError, "")
            .Repond("POST", "/api/companion/moi", HttpStatusCode.OK, Moi);
        var compte = Compte();

        await compte.RefuserAsync(delier: true, Ct);
        await PremiereReponseAsync(compte);

        Assert.Equal("DELETE", _api.Requetes[0].Methode);
        Assert.False(JsonDocument.Parse(_api.Requetes[1].Corps).RootElement.GetProperty("lier").GetBoolean());
    }

    [Fact]
    public async Task Un_jeton_refuse_deconnecte_l_app()
    {
        _session.Ecrire(new SessionDiscord(Url, "JETON"));
        _api.Repond("POST", "/api/companion/moi", HttpStatusCode.Unauthorized, "{}");
        var compte = Compte();
        var deconnexions = 0;
        compte.Deconnecte += () => deconnexions++;

        await compte.ConfirmerAsync(Ct);
        await compte.ConfirmerAsync(Ct);

        Assert.Equal(1, deconnexions);
        Assert.False(compte.Connecte);
        Assert.Single(_api.Requetes);
    }

    private sealed class SessionEnMemoire : IStockageSession
    {
        private SessionDiscord? _valeur;
        public SessionDiscord? Lire() => _valeur;
        public void Ecrire(SessionDiscord session) => _valeur = session;
        public void Effacer() => _valeur = null;
    }
}

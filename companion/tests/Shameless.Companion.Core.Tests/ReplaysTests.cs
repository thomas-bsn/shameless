using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Shameless.Companion.Core.Tests;

// Seam : EnvoiReplays, branché sur EnvoiRapports comme dans l'app. Client LoL et API simulés.
public class ReplaysTests
{
    private const string Partie = "EUW1_100";
    private const string UriTimeline = "/lol-match-history/v1/game-timelines/100";
    private const string UriHistorique = "/lol-match-history/v1/games/100";
    private const string Timeline = """{"frames":[{"timestamp":0,"participantFrames":{"1":{"position":{"x":1,"y":2}}},"champInconnu":[1.50]}]}""";
    private const string Historique = """
        {"gameId":100,"participantIdentities":[{"participantId":1,"player":{"puuid":"puuid-un","summonerName":"Nom Prive","accountId":7}}],
         "participants":[{"participantId":1,"teamId":200,"championId":64,"stats":{"kills":3}}]}
        """;

    private static readonly CancellationToken Ct = TestContext.Current.CancellationToken;

    private readonly ClientLolSimule _client = new();
    private readonly ApiSimulee _api = new();
    private readonly JournalEnMemoire _journal = new();
    private readonly List<TimeSpan> _attentes = [];
    private readonly List<ResultatEnvoi> _resultats = [];
    private readonly StockageEnMemoire _stockage = new();
    private readonly IdentifiantsFixes _ids = new(new IdentifiantsCompanion("https://shameless.example/", "CODE"));
    private readonly List<Task> _envois = [];

    public ReplaysTests()
    {
        _client.Reponses[UriTimeline] = [new(200, Timeline)];
        _client.Reponses[UriHistorique] = [new(200, Historique)];
        RepondAuRapport("Accepte");
        _api.Repond("POST", "/companion/CODE/replays", HttpStatusCode.NoContent, "");
    }

    private void RepondAuRapport(string statut) =>
        _api.Repond("POST", "/companion/CODE/rapports", HttpStatusCode.OK, $$"""{"statut":"{{statut}}"}""");

    private EnvoiReplays Replays() => new(_client, _api.Client(), _journal,
        new OptionsEnvoi(TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(20), 4),
        (delai, _) => { lock (_attentes) _attentes.Add(delai); return Task.CompletedTask; });

    /// <summary>La fin de game telle que l'app la branche : le Rapport part, le replay suit.</summary>
    private async Task FinDeGameAsync(bool preparer = true)
    {
        var replays = Replays();
        var envoi = new EnvoiRapports(_stockage, _ids, _api.Client(), _journal);
        envoi.Resultat += _resultats.Add;
        envoi.RapportRecu += (id, ids) => _envois.Add(replays.EnvoyerAsync(id, ids, Ct));
        if (preparer) replays.Preparer(Partie, Ct);
        await envoi.SoumettreAsync(new RapportDeGame(Partie, new JsonObject(), []), Ct);
        await Task.WhenAll(_envois);
    }

    private List<RequeteRecue> Envoyes() => _api.Requetes.Where(r => r.Url.EndsWith("/replays")).ToList();

    [Theory]
    [InlineData("Accepte")]
    [InlineData("EnRevue")]
    public async Task Le_replay_part_apres_le_Rapport_avec_le_meme_Code_et_la_timeline_brute(string statut)
    {
        RepondAuRapport(statut);

        await FinDeGameAsync();

        var posts = _api.Requetes.Where(r => r.Methode == "POST").Select(r => r.Url).ToList();
        Assert.Equal(["https://shameless.example/companion/CODE/rapports", "https://shameless.example/companion/CODE/replays"], posts);
        var corps = JsonDocument.Parse(Assert.Single(Envoyes()).Corps).RootElement;
        Assert.Equal(Partie, corps.GetProperty("riotMatchId").GetString());
        Assert.Equal(Timeline, corps.GetProperty("timeline").GetRawText());
        // De l'historique, seulement le lien entre participant et joueur : ni pseudo, ni compte, ni stats.
        Assert.Equal("""[{"participantId":1,"player":{"puuid":"puuid-un"}}]""", corps.GetProperty("participantIdentities").GetRawText());
        Assert.Equal("""[{"participantId":1,"teamId":200,"championId":64}]""", corps.GetProperty("participants").GetRawText());
    }

    [Fact]
    public async Task Une_timeline_en_retard_est_relue_a_intervalles_croissants()
    {
        _client.Reponses[UriTimeline] = [new(404, "{}"), new(200, """{"frames":[]}"""), new(200, "pas du json"), new(200, Timeline)];

        await FinDeGameAsync();

        Assert.Single(Envoyes());
        Assert.Equal([5, 10, 20], _attentes.Select(a => (int)a.TotalSeconds));
    }

    [Fact]
    public async Task Sans_timeline_le_replay_est_abandonne_avec_une_ligne_de_journal_et_le_Rapport_est_accepte()
    {
        _client.Reponses[UriTimeline] = [new(500, "")];

        await FinDeGameAsync();

        Assert.Empty(Envoyes());
        Assert.Equal(IssueEnvoi.Accepte, Assert.Single(_resultats).Issue);
        Assert.Single(_journal.Lignes, l => l.Contains("Replay EUW1_100") && l.Contains("abandonné"));
        Assert.Equal(4, _client.Lectures.Count(l => l == UriTimeline));
    }

    [Theory]
    [InlineData("Rejete")]
    [InlineData("")]
    public async Task Sans_Rapport_recu_par_l_API_aucun_replay_ne_part(string statut)
    {
        if (statut == "") _api.Repond("POST", "/companion/CODE/rapports", HttpStatusCode.Conflict, "{}");
        else RepondAuRapport(statut);

        await FinDeGameAsync();

        Assert.Empty(Envoyes());
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound, 1)]
    [InlineData(HttpStatusCode.RequestEntityTooLarge, 1)]
    [InlineData(HttpStatusCode.ServiceUnavailable, 4)]
    public async Task Un_refus_est_definitif_une_erreur_serveur_est_reessayee_puis_abandonnee_sans_rien_montrer(HttpStatusCode statut, int essais)
    {
        _api.Repond("POST", "/companion/CODE/replays", statut, "");

        await FinDeGameAsync();

        Assert.Equal(essais, Envoyes().Count);
        Assert.Equal(IssueEnvoi.Accepte, Assert.Single(_resultats).Issue);
        Assert.Contains(_journal.Lignes, l => l.StartsWith("Replay EUW1_100") && !l.Contains("CODE"));
    }

    [Fact]
    public async Task Le_client_LoL_ferme_avant_que_l_API_recoive_le_Rapport_ne_perd_pas_le_replay()
    {
        var replays = Replays();
        replays.Preparer(Partie, Ct);
        while (_client.Lectures.Count < 2) await Task.Delay(5, Ct);
        _client.Reponses.Clear();

        await replays.EnvoyerAsync(Partie, _ids.Lire()!, Ct);

        Assert.Single(Envoyes());
    }

    [Fact]
    public async Task Apres_un_relancement_la_timeline_est_relue_quand_le_Rapport_en_file_est_recu()
    {
        await FinDeGameAsync(preparer: false);

        Assert.Single(Envoyes());
    }

    [Fact]
    public async Task Une_timeline_qui_ne_repond_jamais_ne_retient_ni_le_Rapport_ni_la_game_suivante()
    {
        var bloque = new TaskCompletionSource();
        var replays = new EnvoiReplays(_client, _api.Client(), _journal, attendre: (_, _) => bloque.Task);
        _client.Reponses[UriTimeline] = [new(404, "{}")];
        var envoi = new EnvoiRapports(_stockage, _ids, _api.Client(), _journal);
        envoi.Resultat += _resultats.Add;
        envoi.RapportRecu += (id, ids) => _ = replays.EnvoyerAsync(id, ids, Ct);

        foreach (var partie in new[] { Partie, "EUW1_101" })
        {
            replays.Preparer(partie, Ct);
            await envoi.SoumettreAsync(new RapportDeGame(partie, new JsonObject(), []), Ct).WaitAsync(TimeSpan.FromSeconds(5), Ct);
        }

        Assert.Equal(["EUW1_100", "EUW1_101"], _resultats.Select(r => r.RiotMatchId));
        Assert.Empty(_stockage.LireFile());
        bloque.SetResult();
    }
}

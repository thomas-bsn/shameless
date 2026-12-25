using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shameless.Tests.Integration.Infrastructure;
using static Shameless.Tests.Integration.Infrastructure.RapportsDeTest;

namespace Shameless.Tests.Integration;

/// <summary>
/// Le Replay d'une game (ADR 0026) : la timeline brute du client LoL, envoyée par le Companion après le
/// Rapport, gardée telle quelle et lue dans un format indépendant de la source.
/// </summary>
public class ReplaysTests(ApiFactory factory) : IntegrationTest(factory)
{
    private const string Partie = "EUW1_7200000001";

    /// <summary>L'ordre des participants du client n'est jamais celui des Équipes : B5 est le n° 1, A1 le n° 10.</summary>
    private static readonly string[] Ordre = ["B5", "B4", "B3", "B2", "B1", "A5", "A4", "A3", "A2", "A1"];

    private static int Numero(string prenom) => Array.IndexOf(Ordre, prenom) + 1;

    private static int Champion(string prenom) =>
        IdClient((prenom[0] == 'A' ? ChampionsA : ChampionsB)[prenom[1] - '1']);

    /// <summary>A1..A5 côté rouge (200), B1..B5 côté bleu (100), sauf <paramref name="equipeDuClient"/>.</summary>
    private static object Replay(
        string riotMatchId = Partie,
        object? timeline = null,
        Func<string, string?>? puuidDe = null,
        Func<string, int>? equipeDuClient = null) => new
    {
        riotMatchId,
        timeline = timeline ?? Timeline(),
        participantIdentities = Ordre.Select((p, i) => new
        {
            participantId = i + 1,
            player = new { puuid = puuidDe == null ? $"puuid-{p}#EUW" : puuidDe(p) }
        }),
        participants = Ordre.Select((p, i) => new
        {
            participantId = i + 1,
            teamId = equipeDuClient?.Invoke(p) ?? (p[0] == 'A' ? 200 : 100),
            championId = Champion(p)
        })
    };

    private static object Timeline(int orDeA1 = 1500, object[]? evenements = null) => new
    {
        frames = new object[]
        {
            new
            {
                timestamp = 0,
                participantFrames = new Dictionary<string, object>
                {
                    [$"{Numero("A1")}"] = new { participantId = Numero("A1"), position = new { x = 14000, y = 14100 }, totalGold = 500, minionsKilled = 0, jungleMinionsKilled = 0 }
                },
                events = Array.Empty<object>()
            },
            new
            {
                timestamp = 60012,
                participantFrames = new Dictionary<string, object>
                {
                    [$"{Numero("A1")}"] = new { participantId = Numero("A1"), position = new { x = 7000, y = 7100 }, totalGold = orDeA1, minionsKilled = 6, jungleMinionsKilled = 4, level = 2 },
                    // Champs absents : ni position, ni or inventés.
                    [$"{Numero("B1")}"] = new { participantId = Numero("B1"), minionsKilled = 3 }
                },
                events = evenements ??
                [
                    new { type = "CHAMPION_KILL", timestamp = 45000, killerId = Numero("A1"), victimId = Numero("B1"), assistingParticipantIds = new[] { Numero("A2") }, position = new { x = 6900, y = 7050 } }
                ]
            }
        }
    };

    private async Task<HttpResponseMessage> EnvoyerAsync(string code, object replay) =>
        await Factory.CreateAnonymousClient().PostAsJsonAsync($"/companion/{Uri.EscapeDataString(code)}/replays", replay, Ct);

    private static async Task<HttpResponseMessage> LireAsync(HttpClient client, int gameId) =>
        await client.GetAsync($"/games/{gameId}/replay", Ct);

    private async Task<(HttpClient Client, CreatedSerie Serie, int GameId, string Code)> GameAsync(int format = 3)
    {
        var client = Factory.CreateSignedInClient();
        var serie = await CreateSerieAsync(client, format);
        var gameId = await PlayGameAsync(client, serie.SeriesId, teamASide: "red");
        return (client, serie, gameId, await CodeCompanionAsync(client, serie.SeriesId));
    }

    private async Task<(HttpClient Client, CreatedSerie Serie, int GameId, string Code)> GameTermineeAsync(int format = 3)
    {
        var game = await GameAsync(format);
        await ReadJsonAsync(await EnvoyerRapportAsync(game.Code, Rapport(Partie, "red", "A")));
        return game;
    }

    private static JsonElement Joueur(JsonElement replay, string prenom) =>
        replay.GetProperty("joueurs").EnumerateArray().Single(j => j.GetProperty("joueur").GetInt32() == Numero(prenom));

    [Fact]
    public async Task Le_replay_envoye_apres_le_Rapport_se_lit_avec_les_joueurs_de_la_game()
    {
        var (client, serie, gameId, code) = await GameTermineeAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await EnvoyerAsync(code, Replay())).StatusCode);

        var replay = await ReadJsonAsync(await LireAsync(client, gameId));
        Assert.Equal(gameId, replay.GetProperty("gameId").GetInt32());
        Assert.Equal(60012, replay.GetProperty("dureeMs").GetInt32());
        Assert.True(replay.GetProperty("trajetsEstimes").GetBoolean());
        Assert.Equal(10, replay.GetProperty("joueurs").GetArrayLength());

        var a1 = Joueur(replay, "A1");
        Assert.Equal(serie.TeamA[0], a1.GetProperty("playerId").GetInt32());
        Assert.Equal(("A1", "Garen", "A", "red"),
            (a1.GetProperty("prenom").GetString(), a1.GetProperty("championId").GetString(),
             a1.GetProperty("equipe").GetString(), a1.GetProperty("side").GetString()));
        Assert.Equal("blue", Joueur(replay, "B5").GetProperty("side").GetString());

        // B1 n'a ni position ni or : ses lignes sont absentes, jamais à zéro.
        Assert.Equal([(0, 10, 14000, 14100), (60012, 10, 7000, 7100)],
            replay.GetProperty("positions").EnumerateArray().Select(p => (p.GetProperty("t").GetInt32(),
                p.GetProperty("joueur").GetInt32(), p.GetProperty("x").GetInt32(), p.GetProperty("y").GetInt32())));
        // Un niveau absent reste inconnu.
        Assert.Equal([null, 2], replay.GetProperty("mesures").EnumerateArray().Select(m =>
            m.GetProperty("niveau") is { ValueKind: JsonValueKind.Number } niveau ? niveau.GetInt32() : (int?)null));
        Assert.Equal([(0, 500, 0), (60012, 1500, 10)],
            replay.GetProperty("mesures").EnumerateArray().Select(m =>
                (m.GetProperty("t").GetInt32(), m.GetProperty("or").GetInt32(), m.GetProperty("cs").GetInt32())));

        var kill = Assert.Single(replay.GetProperty("evenements").EnumerateArray());
        Assert.Equal((45000, "kill", "red", Numero("A1"), Numero("B1"), 6900),
            (kill.GetProperty("t").GetInt32(), kill.GetProperty("type").GetString(), kill.GetProperty("side").GetString(),
             kill.GetProperty("tueur").GetInt32(), kill.GetProperty("victime").GetInt32(), kill.GetProperty("x").GetInt32()));
        Assert.Equal([Numero("A2")], kill.GetProperty("assistants").EnumerateArray().Select(a => a.GetInt32()));
    }

    [Fact]
    public async Task Les_objectifs_et_les_batiments_donnent_le_side_qui_reussit_l_action()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        object Monstre(int t, string type) => new { type = "ELITE_MONSTER_KILL", timestamp = t, killerId = Numero("B2"), monsterType = type, monsterSubType = "" };
        await EnvoyerAsync(code, Replay(timeline: Timeline(evenements:
        [
            // Désordonnés exprès ; types inconnus et événements sans date tolérés.
            new { type = "BUILDING_KILL", timestamp = 900, killerId = 0, teamId = 100, buildingType = "TOWER_BUILDING" },
            new { type = "BUILDING_KILL", timestamp = 1000, killerId = Numero("B2"), teamId = 200, buildingType = "INHIBITOR_BUILDING" },
            Monstre(100, "DRAGON"), Monstre(200, "BARON_NASHOR"), Monstre(300, "RIFTHERALD"), Monstre(400, "HORDE"),
            Monstre(500, "ATAKHAN"), Monstre(600, "MONSTRE_FUTUR"),
            new { type = "WARD_PLACED", timestamp = 700 }, new { type = "CHAMPION_KILL" }, 42,
            new { type = "CHAMPION_KILL", timestamp = 800, killerId = 0, victimId = Numero("A1") }
        ])));

        var evenements = (await ReadJsonAsync(await LireAsync(client, gameId))).GetProperty("evenements").EnumerateArray()
            .Select(e => (e.GetProperty("t").GetInt32(), e.GetProperty("type").GetString(), e.GetProperty("detail").GetString(), e.GetProperty("side").GetString()));

        Assert.Equal(
        [
            (100, "objectif", "dragon", "blue"), (200, "objectif", "baron", "blue"), (300, "objectif", "herald", "blue"),
            (400, "objectif", "grubs", "blue"), (500, "objectif", "atakhan", "blue"), (600, "objectif", "autre", "blue"),
            (800, "kill", null, null), (900, "batiment", "tour", "red"), (1000, "batiment", "inhibiteur", "blue")
        ], evenements);
    }

    [Fact]
    public async Task Un_dragon_porte_son_element_et_reste_un_dragon_si_son_type_est_inconnu()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        object Monstre(int t, string type, object? sousType) => new { type = "ELITE_MONSTER_KILL", timestamp = t, monsterType = type, monsterSubType = sousType };
        await EnvoyerAsync(code, Replay(timeline: Timeline(evenements:
        [
            Monstre(100, "DRAGON", "HEXTECH_DRAGON"), Monstre(200, "DRAGON", "EARTH_DRAGON"), Monstre(300, "DRAGON", "WATER_DRAGON"),
            Monstre(400, "DRAGON", "FIRE_DRAGON"), Monstre(500, "DRAGON", "AIR_DRAGON"), Monstre(600, "DRAGON", "CHEMTECH_DRAGON"),
            Monstre(700, "DRAGON", "ELDER_DRAGON"), Monstre(800, "DRAGON", "DRAGON_FUTUR"), Monstre(900, "DRAGON", 42),
            Monstre(1000, "HORDE", "FIRE_DRAGON")
        ])));

        var evenements = (await ReadJsonAsync(await LireAsync(client, gameId))).GetProperty("evenements").EnumerateArray()
            .Select(e => (e.GetProperty("detail").GetString(), e.GetProperty("element").GetString()));

        Assert.Equal(
        [
            ("dragon", "hextech"), ("dragon", "earth"), ("dragon", "water"), ("dragon", "fire"), ("dragon", "air"),
            ("dragon", "chemtech"), ("dragon", "elder"), ("dragon", null), ("dragon", null), ("grubs", null)
        ], evenements);
    }

    [Fact]
    public async Task Un_doublon_ne_cree_ni_ne_change_rien_meme_en_simultane()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay());

        var renvois = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => EnvoyerAsync(code, Replay(timeline: Timeline(orDeA1: 9999)))));

        Assert.All(renvois, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
        var mesures = (await ReadJsonAsync(await LireAsync(client, gameId))).GetProperty("mesures");
        Assert.Equal([500, 1500], mesures.EnumerateArray().Select(m => m.GetProperty("or").GetInt32()));
    }

    [Fact]
    public async Task Les_premiers_envois_simultanes_sont_tous_acceptes()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();

        var envois = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => EnvoyerAsync(code, Replay())));

        Assert.All(envois, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
        Assert.Equal(HttpStatusCode.OK, (await LireAsync(client, gameId)).StatusCode);
    }

    [Fact]
    public async Task Le_replay_de_la_derniere_game_passe_alors_que_la_Serie_est_terminee()
    {
        var (client, _, gameId, code) = await GameTermineeAsync(format: 1);

        Assert.Equal(HttpStatusCode.NoContent, (await EnvoyerAsync(code, Replay())).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await LireAsync(client, gameId)).StatusCode);
    }

    [Fact]
    public async Task Un_replay_sans_game_connue_est_refuse()
    {
        var (client, _, gameId, code) = await GameAsync();

        await AssertRefusAsync(await EnvoyerAsync(code, Replay()), HttpStatusCode.NotFound);
        await AssertRefusAsync(await EnvoyerAsync("code-inconnu", Replay()), HttpStatusCode.NotFound);
        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
        await AssertRefusAsync(await LireAsync(client, 999999), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Un_replay_d_une_game_d_une_autre_Serie_est_refuse()
    {
        var (client, serie, gameId, _) = await GameTermineeAsync(format: 1);
        var revanche = await ReadJsonAsync(await client.PostAsJsonAsync("/series",
            new { teamA = serie.TeamA, teamB = serie.TeamB, format = 1, fearless = false }, Ct));
        var autreCode = await CodeCompanionAsync(client, revanche.GetProperty("seriesId").GetInt32());

        await AssertRefusAsync(await EnvoyerAsync(autreCode, Replay()), HttpStatusCode.Conflict);
        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Le_replay_d_un_Rapport_en_revue_attend_la_decision_et_ne_s_accroche_pas_a_un_autre_Rapport()
    {
        var (client, serie, gameId, code) = await GameAsync();
        await CreatePlayerAsync(client, "X1");
        await ReadJsonAsync(await EnvoyerRapportAsync(code, Rapport(Partie, "red", "A", equipeA: ["A1", "A2", "A3", "A4", "X1"])));
        Assert.Equal(HttpStatusCode.NoContent, (await EnvoyerAsync(code, Replay())).StatusCode);
        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);

        var revue = (await ReadJsonAsync(await client.GetAsync($"/series/{serie.SeriesId}", Ct))).GetProperty("games")[0].GetProperty("rapportEnRevue");
        await ReadJsonAsync(await client.PostAsync($"/rapports/{revue.GetProperty("id").GetInt32()}/rejeter", null, Ct));
        await ReadJsonAsync(await EnvoyerRapportAsync(code, Rapport("EUW1_7200000002", "red", "A")));

        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Le_replay_d_un_Rapport_en_revue_apparait_quand_l_organisateur_l_accepte()
    {
        var (client, serie, gameId, code) = await GameAsync();
        await CreatePlayerAsync(client, "X1");
        await ReadJsonAsync(await EnvoyerRapportAsync(code, Rapport(Partie, "red", "A", equipeA: ["A1", "A2", "A3", "A4", "X1"])));
        await EnvoyerAsync(code, Replay(puuidDe: p => p == "A5" ? "puuid-X1#EUW" : $"puuid-{p}#EUW"));

        var revue = (await ReadJsonAsync(await client.GetAsync($"/series/{serie.SeriesId}", Ct))).GetProperty("games")[0].GetProperty("rapportEnRevue");
        await ReadJsonAsync(await client.PostAsync($"/rapports/{revue.GetProperty("id").GetInt32()}/accepter", null, Ct));

        // Le n° d'A5 est joué par X1, absent de la game : introuvable, avec le champion et le side du client.
        var inconnu = Joueur(await ReadJsonAsync(await LireAsync(client, gameId)), "A5");
        Assert.Equal(JsonValueKind.Null, inconnu.GetProperty("playerId").ValueKind);
        Assert.Equal(("Thresh", "A", "red"),
            (inconnu.GetProperty("championId").GetString(), inconnu.GetProperty("equipe").GetString(), inconnu.GetProperty("side").GetString()));
    }

    [Fact]
    public async Task Sans_PUUID_utilisable_le_champion_unique_de_la_game_designe_le_joueur()
    {
        var (client, serie, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay(puuidDe: p => p == "A1" ? "puuid-A1#EUW" : p == "A2" ? null : "00000000-0000-0000-0000-000000000000"));

        var replay = await ReadJsonAsync(await LireAsync(client, gameId));

        Assert.Equal(serie.TeamA[1], Joueur(replay, "A2").GetProperty("playerId").GetInt32());
        Assert.Equal(serie.TeamB[3], Joueur(replay, "B4").GetProperty("playerId").GetInt32());
    }

    [Fact]
    public async Task L_equipe_et_le_side_viennent_de_la_game_meme_si_le_client_les_inverse()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay(
            puuidDe: p => p == "A5" ? "puuid-inconnu" : $"puuid-{p}#EUW",
            equipeDuClient: p => p[0] == 'A' ? 100 : 200));

        var replay = await ReadJsonAsync(await LireAsync(client, gameId));

        Assert.Equal("red", Joueur(replay, "A1").GetProperty("side").GetString());
        Assert.Equal("red", Joueur(replay, "A5").GetProperty("side").GetString());
    }

    [Fact]
    public async Task Le_replay_suit_la_correction_puis_la_suppression_de_la_game()
    {
        var (client, serie, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay());
        var x1 = await CreatePlayerAsync(client, "X1");
        var admin = Factory.CreateAdminClient();

        await ReadJsonAsync(await admin.PutAsJsonAsync($"/games/{gameId}/correction",
            new { teamA = new[] { x1 }.Concat(serie.TeamA[1..]), teamB = serie.TeamB }, Ct));
        var replay = await ReadJsonAsync(await LireAsync(client, gameId));
        Assert.Equal(JsonValueKind.Null, Joueur(replay, "A1").GetProperty("playerId").ValueKind);
        Assert.Equal(serie.TeamA[1], Joueur(replay, "A2").GetProperty("playerId").GetInt32());

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/games/{gameId}", Ct)).StatusCode);
        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Une_timeline_illisible_est_refusee_sans_toucher_la_game()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();

        foreach (var timeline in new object[] { "texte", new { }, new { frames = Array.Empty<object>() }, new { frames = 3 } })
            await AssertRefusAsync(await EnvoyerAsync(code, Replay(timeline: timeline)), HttpStatusCode.BadRequest);
        await AssertRefusAsync(await EnvoyerAsync(code, new { riotMatchId = Partie, timeline = Timeline() }), HttpStatusCode.BadRequest);
        await AssertRefusAsync(await EnvoyerAsync(code, Replay(riotMatchId: "")), HttpStatusCode.BadRequest);

        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
        Assert.Equal("completed", (await ReadJsonAsync(await client.GetAsync($"/games/{gameId}", Ct))).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Le_replay_se_lit_comme_la_page_de_la_game_sans_session_si_le_site_est_public()
    {
        var (_, _, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay());

        var visiteur = Factory.CreateAnonymousClient();
        Assert.Equal(HttpStatusCode.OK, (await LireAsync(visiteur, gameId)).StatusCode);
        await FermerLeSiteAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await LireAsync(visiteur, gameId)).StatusCode);
    }

    [Fact]
    public async Task Le_catalogue_en_panne_n_empeche_pas_de_lire_le_replay()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay());
        Factory.Champions.Indisponible = true;

        Assert.Equal("Garen", Joueur(await ReadJsonAsync(await LireAsync(client, gameId)), "A1").GetProperty("championId").GetString());
    }

    [Fact]
    public async Task Un_JSON_tronque_ou_imbrique_a_l_exces_est_refuse()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        var gouffre = $"{{\"riotMatchId\":\"{Partie}\",\"timeline\":{string.Concat(Enumerable.Repeat("[", 100_000))}{string.Concat(Enumerable.Repeat("]", 100_000))}}}";

        foreach (var corps in new[] { "", "null", "[]", "{\"riotMatchId\":", gouffre })
        {
            using var contenu = new StringContent(corps, System.Text.Encoding.UTF8, "application/json");
            var reponse = await Factory.CreateAnonymousClient().PostAsync($"/companion/{Uri.EscapeDataString(code)}/replays", contenu, Ct);
            Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
        }

        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Aucun_PUUID_ne_sort_du_replay()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        await EnvoyerAsync(code, Replay(puuidDe: p => p == "A5" ? "puuid-inconnu" : $"puuid-{p}#EUW"));

        Assert.DoesNotContain("puuid", await (await LireAsync(client, gameId)).Content.ReadAsStringAsync(Ct), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Un_replay_trop_lourd_est_refuse_par_le_serveur()
    {
        var (client, _, gameId, code) = await GameTermineeAsync();
        // La taille du corps est limitée par Kestrel, que le serveur de test en mémoire n'utilise pas.
        await using var kestrel = Factory.WithWebHostBuilder(_ => { });
        kestrel.UseKestrel(0);
        kestrel.StartServer();

        // Expect: 100-continue : le refus arrive avant le corps, sans connexion coupée en plein envoi.
        using var requete = new HttpRequestMessage(HttpMethod.Post, $"/companion/{Uri.EscapeDataString(code)}/replays")
        {
            Content = JsonContent.Create(Replay(timeline: new { frames = new[] { new string('x', 5 * 1024 * 1024) } }))
        };
        await requete.Content.LoadIntoBufferAsync(Ct);
        requete.Headers.ExpectContinue = true;
        var reponse = await kestrel.CreateClient().SendAsync(requete, Ct);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, reponse.StatusCode);
        Assert.Equal("application/problem+json", reponse.Content.Headers.ContentType?.MediaType);
        await AssertRefusAsync(await LireAsync(client, gameId), HttpStatusCode.NotFound);
    }
}

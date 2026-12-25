using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Shameless.Companion.Core;

/// <summary>
/// Envoie le Replay d'une game (ADR 0026) : la timeline du client LoL, brute, et de quoi relier ses participants
/// aux joueurs. C'est un bonus : tout se passe en arrière-plan, rien ne remonte au joueur ni à l'envoi du Rapport,
/// et un échec n'est qu'une ligne de journal.
/// </summary>
/// <remarks>
/// La lecture commence dès la fin de la game (le client LoL est encore ouvert) ; l'envoi attend que l'API ait reçu
/// le Rapport, même s'il est resté longtemps en file. Après un relancement du Companion, la timeline est relue.
/// </remarks>
public sealed class EnvoiReplays(
    IClientLol client,
    HttpClient http,
    IJournal journal,
    OptionsEnvoi? options = null,
    Func<TimeSpan, CancellationToken, Task>? attendre = null)
{
    /// <summary>Environ quatre minutes d'essais : l'historique du client arrive parfois en retard.</summary>
    private static readonly OptionsEnvoi OptionsParDefaut = new(TimeSpan.FromSeconds(5), TimeSpan.FromMinutes(1), 8);

    private readonly OptionsEnvoi _options = options ?? OptionsParDefaut;
    private readonly Func<TimeSpan, CancellationToken, Task> _attendre = attendre ?? Task.Delay;
    private readonly Dictionary<string, Task<string?>> _lectures = [];

    /// <summary>La game vient de finir : lit sa timeline sans attendre. Ne lève rien.</summary>
    public void Preparer(string riotMatchId, CancellationToken ct = default) => Lecture(riotMatchId, ct);

    /// <summary>L'API a reçu le Rapport avec ces identifiants : envoie le replay avec les mêmes. La tâche rendue n'échoue jamais.</summary>
    public Task EnvoyerAsync(string riotMatchId, IdentifiantsCompanion ids, CancellationToken ct = default) => Task.Run(async () =>
    {
        if (await Lecture(riotMatchId, ct) is { } corps)
            await EssayerAsync($"Replay {riotMatchId} : envoi abandonné", () => PosterAsync(riotMatchId, corps, ids, ct), ct);
        lock (_lectures) _lectures.Remove(riotMatchId);
    }, CancellationToken.None);

    private Task<string?> Lecture(string riotMatchId, CancellationToken ct)
    {
        lock (_lectures)
        {
            if (!_lectures.TryGetValue(riotMatchId, out var lecture))
                _lectures[riotMatchId] = lecture = Task.Run(
                    () => EssayerAsync($"Replay {riotMatchId} : lecture abandonnée", () => LireAsync(riotMatchId, ct), ct), CancellationToken.None);
            return lecture;
        }
    }

    /// <summary>Essaie, à intervalles croissants, jusqu'à un résultat ; null après le dernier essai.</summary>
    private async Task<string?> EssayerAsync(string abandon, Func<Task<string?>> essai, CancellationToken ct)
    {
        var raison = "pas encore disponible";
        for (var n = 1; !ct.IsCancellationRequested; n++)
        {
            try
            {
                if (await essai() is { } resultat) return resultat;
            }
            catch (Exception e)
            {
                raison = e.Message;
            }
            if (n >= _options.EssaisAvantEchec) break;
            try
            {
                await _attendre(_options.DelaiApres(n), ct);
            }
            catch (OperationCanceledException)
            {
                return null;
            }
        }
        if (!ct.IsCancellationRequested) journal.Ecrire($"{abandon} après {_options.EssaisAvantEchec} essais : {raison}");
        return null;
    }

    private async Task<string?> LireAsync(string riotMatchId, CancellationToken ct)
    {
        var gameId = riotMatchId[(riotMatchId.LastIndexOf('_') + 1)..];
        var timeline = await LireJsonAsync($"/lol-match-history/v1/game-timelines/{gameId}", ct);
        if (timeline?["frames"] is not JsonArray { Count: > 0 }) return null;
        var historique = await LireJsonAsync($"/lol-match-history/v1/games/{gameId}", ct);
        if (historique?["participants"] is not JsonArray { Count: > 0 } participants) return null;

        // Liste blanche : de l'historique, seulement ce que la timeline ne dit pas (qui est le participant n° 1 à 10).
        return new JsonObject
        {
            ["riotMatchId"] = riotMatchId,
            ["timeline"] = timeline,
            ["participantIdentities"] = new JsonArray((historique["participantIdentities"] as JsonArray ?? []).Select(i => (JsonNode)new JsonObject
            {
                ["participantId"] = i?["participantId"]?.DeepClone(),
                ["player"] = new JsonObject { ["puuid"] = i?["player"]?["puuid"]?.DeepClone() },
            }).ToArray()),
            ["participants"] = new JsonArray(participants.Select(p => (JsonNode)new JsonObject
            {
                ["participantId"] = p?["participantId"]?.DeepClone(),
                ["teamId"] = p?["teamId"]?.DeepClone(),
                ["championId"] = p?["championId"]?.DeepClone(),
            }).ToArray()),
        }.ToJsonString();
    }

    private async Task<JsonObject?> LireJsonAsync(string chemin, CancellationToken ct)
    {
        var reponse = await client.LireAsync(chemin, ct);
        return reponse.Statut == 200 ? JsonNode.Parse(reponse.Corps) as JsonObject : null;
    }

    /// <summary>Non null quand il n'y a plus rien à essayer : replay reçu, ou refusé pour de bon.</summary>
    private async Task<string?> PosterAsync(string riotMatchId, string corps, IdentifiantsCompanion ids, CancellationToken ct)
    {
        var url = $"{ids.UrlInstance.TrimEnd('/')}/companion/{Uri.EscapeDataString(ids.Code)}/replays";
        using var contenu = new StringContent(corps, Encoding.UTF8, "application/json");
        using var reponse = await http.PostAsync(url, contenu, ct);
        var statut = (int)reponse.StatusCode;
        if (statut is >= 500 or 408 or 429) throw new HttpRequestException($"l'API a répondu {statut}");
        var issue = reponse.IsSuccessStatusCode ? "envoyé" : $"refusé par l'API ({statut})";
        journal.Ecrire($"Replay {riotMatchId} {issue}");
        return issue;
    }
}

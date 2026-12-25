using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Shameless.Application.Bot;
using Shameless.Application.Interfaces;
using Shameless.Application.Discord;

namespace Shameless.Infrastructure.Integrations.Bot;

/// <summary>
/// Client HTTP du bot Discord (contrat <c>docs/shameless.md</c> de harceleur_bot). Les candidats vocaux
/// portent la clé API → bot en <c>Authorization: Bearer</c> ; chaque webhook est signé HMAC-SHA256 sur
/// <c>"{timestamp}." + corps brut</c>, avec un timestamp frais à chaque tentative.
/// </summary>
public sealed class BotDiscordClient : IBotDiscord
{
    public const string CheminCandidatsVocaux = "internal/shameless/voice-candidates";
    public const string CheminSante = "internal/shameless/health";
    public const string CheminWebhook = "internal/shameless/webhook";

    /// <summary>Le JSON du contrat du bot : snake_case, nulls omis (tout champ du snapshot est optionnel).</summary>
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;
    private readonly BotOptions _options;
    private readonly TimeProvider _clock;

    public BotDiscordClient(HttpClient http, IOptions<BotOptions> options, TimeProvider clock)
    {
        _http = http;
        _options = options.Value;
        _clock = clock;
    }

    public async Task<CandidatsVocauxDuBot> GetCandidatsVocauxAsync(CancellationToken cancellationToken = default)
    {
        if (!_options.AppelsActifs)
            throw new BotIndisponibleException("L'intégration du bot Discord n'est pas configurée sur cette Instance.");

        using var request = new HttpRequestMessage(HttpMethod.Get, Url(CheminCandidatsVocaux));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.OutboundApiKey);
        try
        {
            using var response = await _http.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
                throw new BotIndisponibleException(response.StatusCode == HttpStatusCode.Unauthorized
                    ? "Le bot Discord refuse la clé de l'API : vérifiez la liaison dans Admin > Bot."
                    : "Le bot Discord n'est pas prêt : réessayez dans un instant.");

            var body = await response.Content.ReadFromJsonAsync<CandidatsVocauxJson>(Json, cancellationToken)
                       ?? throw new BotIndisponibleException("Le bot Discord a répondu une liste illisible.");
            return new CandidatsVocauxDuBot(
                body.ChannelId,
                (body.MemberIds ?? []).Select(DiscordId.Lire).OfType<DiscordId>().Select(id => id.Valeur).ToList());
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            throw new BotIndisponibleException("Le bot Discord ne répond pas : réessayez dans un instant.", ex);
        }
    }

    public async Task<SanteDuBot> GetSanteAsync(CancellationToken cancellationToken = default)
    {
        if (!_options.AppelsActifs)
            throw new BotIndisponibleException("Aucun bot Discord n'est lié à cette Instance, ou sa clé manque.");

        using var request = new HttpRequestMessage(HttpMethod.Get, Url(CheminSante));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.OutboundApiKey);
        if (_options.WebhooksActifs) Signer(request, []);
        try
        {
            using var response = await _http.SendAsync(request, cancellationToken);
            if (response.StatusCode == HttpStatusCode.Unauthorized)
                return new SanteDuBot(true, false, "Uchuu refuse la clé de Shameless : refais la liaison avec un nouveau code.", null);
            if (response.StatusCode == HttpStatusCode.NotFound)
                return new SanteDuBot(true, null, "Uchuu ne connaît pas encore cette vérification : mets le bot à jour, ou vérifie son adresse.", null);
            if (!response.IsSuccessStatusCode)
                return new SanteDuBot(true, null, $"Uchuu a répondu une erreur (HTTP {(int)response.StatusCode}).", null);

            var sante = await response.Content.ReadFromJsonAsync<SanteJson>(Json, cancellationToken) ?? new SanteJson();
            return new SanteDuBot(true, true, null, new DetailDeLaSante(
                sante.WebhookSignatureOk,
                sante.Discord?.Connected ?? false,
                sante.Discord?.LatencyMs,
                sante.Guild?.Name,
                sante.Api?.Ok ?? false,
                sante.Api?.Error,
                (sante.Features ?? []).Select(f => new FonctionDuBot(f.Key, f.Label, f.Enabled, f.Channel?.Name, f.Ok, f.Problem)).ToList()));
        }
        catch (JsonException)
        {
            return new SanteDuBot(true, null, "La réponse d'Uchuu est illisible : vérifie l'adresse du bot.", null);
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return new SanteDuBot(false, null, "Uchuu ne répond pas : vérifie qu'il est lancé et que son adresse est la bonne.", null);
        }
    }

    public async Task<ResultatLivraison> EnvoyerWebhookAsync(WebhookDuBot webhook, CancellationToken cancellationToken = default)
    {
        if (!_options.WebhooksActifs)
            return new ResultatLivraison(LivraisonWebhook.ARetenter, "webhooks non configurés");

        var corps = JsonSerializer.SerializeToUtf8Bytes(new
        {
            version = 1,
            event_id = webhook.EventId,
            type = webhook.Type,
            occurred_at = webhook.OccurredAt.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture),
            data = webhook.Data
        }, Json);

        using var request = new HttpRequestMessage(HttpMethod.Post, Url(CheminWebhook));
        request.Content = new ByteArrayContent(corps) { Headers = { ContentType = new MediaTypeHeaderValue("application/json") } };
        Signer(request, corps);
        try
        {
            using var response = await _http.SendAsync(request, cancellationToken);
            var statut = (int)response.StatusCode;
            return statut switch
            {
                >= 200 and < 300 => new ResultatLivraison(LivraisonWebhook.Livree),
                // 401 : clés en cours d'échange, ou à corriger dans Admin > Bot.
                401 or 409 or 408 or 429 or >= 500 => new ResultatLivraison(LivraisonWebhook.ARetenter, $"HTTP {statut}"),
                _ => new ResultatLivraison(LivraisonWebhook.Refusee, $"HTTP {statut}")
            };
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return new ResultatLivraison(LivraisonWebhook.ARetenter, ex.Message);
        }
    }

    /// <summary>Signe ce corps avec un timestamp frais.</summary>
    private void Signer(HttpRequestMessage request, byte[] corps)
    {
        var timestamp = _clock.GetUtcNow().ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        request.Headers.Add("X-Shameless-Timestamp", timestamp);
        request.Headers.Add("X-Shameless-Signature", Signature(_options.WebhookSecret!, timestamp, corps));
    }

    /// <summary><c>sha256=</c> + hex(HMAC-SHA256(secret, <c>"{timestamp}."</c> + corps)).</summary>
    public static string Signature(string secret, string timestamp, byte[] corps)
    {
        var signe = Encoding.UTF8.GetBytes(timestamp + ".").Concat(corps).ToArray();
        return "sha256=" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), signe));
    }

    private Uri Url(string chemin) => new(new Uri(_options.Url!.TrimEnd('/') + "/"), chemin);

    private sealed record CandidatsVocauxJson(string? ChannelId, List<string>? MemberIds);

    private sealed record SanteJson(
        DiscordJson? Discord = null, NomJson? Guild = null, bool WebhookSignatureOk = false, ApiJson? Api = null, List<FonctionJson>? Features = null);

    private sealed record DiscordJson(bool Connected, int? LatencyMs);

    private sealed record NomJson(string? Name);

    private sealed record ApiJson(bool Ok, string? Error);

    private sealed record FonctionJson(string Key, string Label, bool Enabled, NomJson? Channel, bool Ok, string? Problem);
}

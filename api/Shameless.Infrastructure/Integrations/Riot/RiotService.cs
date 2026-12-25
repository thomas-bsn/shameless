using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shameless.Application.DTOs.Riot;
using Shameless.Application.Interfaces;
using Shameless.Application.Riot;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Polly.CircuitBreaker;

namespace Shameless.Infrastructure.Integrations.Riot;

public sealed class RiotService : IRiotService
{
    private readonly HttpClient _http;
    private readonly RiotApiOptions _options;
    private readonly ILogger<RiotService> _logger;

    public RiotService(
        HttpClient http,
        IOptions<RiotApiOptions> options,
        ILogger<RiotService> logger)
    {
        _http = http;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<string?> GetPuuidFromRiotIdAsync(string riotId)
    {
        var (gameName, tagLine) = SplitRiotId(riotId);
        try
        {
            var res = await GetAsync<AccountResponse>($"riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}");
            return res?.puuid;
        }
        catch (RiotException ex) when (ex.Cause == CauseEchecRiot.Introuvable)
        {
            _logger.LogWarning("Riot account not found: {GameName}#{TagLine}", gameName, tagLine);
            return null;
        }
    }

    public async Task<string?> GetRiotIdFromPuuidAsync(string puuid)
    {
        try
        {
            var res = await GetAsync<AccountResponse>($"riot/account/v1/accounts/by-puuid/{Uri.EscapeDataString(puuid)}");
            return res == null ? null : $"{res.gameName}#{res.tagLine}";
        }
        catch (RiotException ex) when (ex.Cause == CauseEchecRiot.Introuvable)
        {
            _logger.LogWarning("Riot account not found for PUUID: {PUUID}", puuid);
            return null;
        }
    }

    /// <summary>
    /// Le rôle et le champion les plus joués sur les 15 dernières parties de SoloQ. Null seulement si Riot répond qu'il n'y a pas
    /// de partie. Toute erreur de Riot (liste ou partie) lève <see cref="RiotException"/> : rien n'est calculé
    /// sur des données partielles. Seule une partie disparue (404) est ignorée.
    /// </summary>
    public async Task<ProfilSoloQ> GetProfilSoloQAsync(string puuid)
    {
        var matchIds = await GetAsync<List<string>>($"lol/match/v5/matches/by-puuid/{Uri.EscapeDataString(puuid)}/ids?queue=420&count=15");
        if (matchIds == null || matchIds.Count == 0) return new ProfilSoloQ(null, null);

        var roles = new List<string>();
        var champions = new List<string>();
        foreach (var matchId in matchIds)
        {
            MatchResponse? match;
            try { match = await GetAsync<MatchResponse>($"lol/match/v5/matches/{matchId}"); }
            catch (RiotException ex) when (ex.Cause == CauseEchecRiot.Introuvable)
            {
                _logger.LogWarning("Match {MatchId} not found, ignored for the SoloQ profile", matchId);
                continue;
            }

            var joueur = match?.Info?.Participants?.FirstOrDefault(p => p.Puuid == puuid);
            if (!string.IsNullOrWhiteSpace(joueur?.TeamPosition)) roles.Add(joueur.TeamPosition);
            if (!string.IsNullOrWhiteSpace(joueur?.ChampionName)) champions.Add(joueur.ChampionName);
        }

        // Seul écart entre l'historique de Riot et Data Dragon : la casse de Fiddlesticks.
        var champion = LePlusFrequent(champions);
        return new ProfilSoloQ(LePlusFrequent(roles), champion == "FiddleSticks" ? "Fiddlesticks" : champion);
    }

    /// <summary>La valeur la plus fréquente ; à égalité, la plus récente (les parties arrivent de la plus récente à la plus ancienne).</summary>
    private static string? LePlusFrequent(List<string> valeurs) =>
        valeurs.GroupBy(v => v).MaxBy(g => g.Count())?.Key;

    public async Task<RiotRanksDto> GetRanksFromPuuidAsync(string puuid)
    {
        var leagues = await GetAsync<List<LeagueResponse>>($"{_options.RegionalBaseUrl}/lol/league/v4/entries/by-puuid/{Uri.EscapeDataString(puuid)}");
        return new RiotRanksDto(Solo: Rank(leagues, "RANKED_SOLO_5x5"), Flex: Rank(leagues, "RANKED_FLEX_SR"));
    }

    public async Task<int?> GetIconeAsync(string puuid) =>
        (await GetAsync<SummonerResponse>($"{_options.RegionalBaseUrl}/lol/summoner/v4/summoners/by-puuid/{Uri.EscapeDataString(puuid)}"))?.ProfileIconId;

    public async Task<CauseEchecRiot?> VerifierCleAsync(string cle)
    {
        try
        {
            // Un compte quelconque, sur l'API dont l'app se sert : « introuvable » veut dire que la clé est passée.
            await GetAsync<AccountResponse>("riot/account/v1/accounts/by-riot-id/Shameless/TEST", cle);
            return null;
        }
        catch (RiotException ex)
        {
            return ex.Cause == CauseEchecRiot.Introuvable ? null : ex.Cause;
        }
    }

    /// <summary>
    /// Un GET sur Riot ; toute réponse non réussie ou tout échec de transport devient une
    /// <see cref="RiotException"/> avec sa cause. <paramref name="cle"/> remplace la clé de l'Instance pour cet appel.
    /// </summary>
    private async Task<T?> GetAsync<T>(string url, string? cle = null)
    {
        try
        {
            using var requete = new HttpRequestMessage(HttpMethod.Get, url);
            if (cle is not null) requete.Headers.Add("X-Riot-Token", cle);
            using var res = await _http.SendAsync(requete);
            if (!res.IsSuccessStatusCode)
            {
                var statut = (int)res.StatusCode;
                var cause = res.StatusCode switch
                {
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => CauseEchecRiot.CleRefusee,
                    HttpStatusCode.TooManyRequests => CauseEchecRiot.LimiteAtteinte,
                    HttpStatusCode.NotFound => CauseEchecRiot.Introuvable,
                    HttpStatusCode.RequestTimeout => CauseEchecRiot.Injoignable,
                    >= HttpStatusCode.InternalServerError => CauseEchecRiot.Panne,
                    _ => CauseEchecRiot.Inattendue
                };
                // Un PUUID chiffré par une autre clé : Riot répond 400 « Exception decrypting <puuid> ».
                if (res.StatusCode == HttpStatusCode.BadRequest
                    && (await res.Content.ReadAsStringAsync()).Contains("Exception decrypting", StringComparison.OrdinalIgnoreCase))
                {
                    cause = CauseEchecRiot.PuuidPerime;
                    // Cette requête a compté dans la limite de la clé : même cadence qu'une réponse réussie.
                    await Task.Delay(_options.RateLimitDelayMs);
                }
                var echec = new RiotException(cause, statut, RiotHttpPolicies.DelaiDeRiot(res));
                _logger.LogWarning("Riot answered {Status} for {Url}: {Cause}", statut, url, echec.Message);
                throw echec;
            }

            await Task.Delay(_options.RateLimitDelayMs);
            return await res.Content.ReadFromJsonAsync<T>();
        }
        catch (RiotException) { throw; }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or BrokenCircuitException)
        {
            _logger.LogError(ex, "Riot unreachable for {Url}", url);
            throw new RiotException(CauseEchecRiot.Injoignable, inner: ex);
        }
        catch (JsonException ex)
        {
            _logger.LogError(ex, "Unreadable Riot response for {Url}", url);
            throw new RiotException(CauseEchecRiot.Inattendue, inner: ex);
        }
    }

    private static RiotRankDto? Rank(List<LeagueResponse>? leagues, string queueType) =>
        leagues?.FirstOrDefault(x => x.QueueType == queueType) is { } league
            ? new RiotRankDto { Tier = league.Tier, Division = league.Rank, LP = league.LeaguePoints }
            : null;

    private static (string GameName, string TagLine) SplitRiotId(string riotId)
    {
        var parts = riotId.Split('#');
        if (parts.Length != 2) throw new ArgumentException("Format invalide, attendu: name#tag");
        return (parts[0], parts[1]);
    }
}

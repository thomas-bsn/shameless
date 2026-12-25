using Shameless.Application.Companion;
using Shameless.Application.DTOs.Match;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Application.Services;

/// <summary>
/// Le Replay d'une game (ADR 0026) : reçu du Companion après le Rapport de la même partie, gardé brut, et
/// converti à la lecture avec la game telle qu'elle est alors (Rapport accepté, composition corrigée).
/// </summary>
public sealed class ReplaysService
{
    private readonly ICustomGameRepository _games;
    private readonly IChampionCatalog _champions;
    private readonly TimeProvider _clock;

    public ReplaysService(ICustomGameRepository games, IChampionCatalog champions, TimeProvider clock)
    {
        _games = games;
        _champions = champions;
        _clock = clock;
    }

    /// <summary>
    /// Garde le replay d'une partie dont la Série du code a déjà reçu le Rapport, même en revue. Déjà reçu,
    /// il ne change rien : le premier est gardé.
    /// </summary>
    public async Task<CommandResult<bool>> RecevoirAsync(int seriesId, string riotMatchId, ReplayDuCompanion replay)
    {
        if (string.IsNullOrWhiteSpace(riotMatchId) || riotMatchId.Length > RapportDeGame.LongueurMaxRiotMatchId)
            return CommandResult<bool>.Invalid(
                $"L'identifiant Riot de la partie est obligatoire ({RapportDeGame.LongueurMaxRiotMatchId} caractères au plus).");
        if (replay.Invalidite() is { } invalidite)
            return CommandResult<bool>.Invalid(invalidite);

        var game = await _games.GetByRiotMatchIdAsync(riotMatchId)
            ?? (await _games.GetRapportByRiotMatchIdAsync(riotMatchId))?.Game;
        if (game == null)
            return CommandResult<bool>.NotFound("Aucune game n'a reçu le Rapport de cette partie : envoyez-le d'abord.");
        if (game.SeriesId != seriesId)
            return CommandResult<bool>.Conflict("Cette partie Riot est déjà rattachée à une game d'une autre Série.");

        await _games.AjouterReplayAsync(new ReplayDeGame
        {
            GameId = game.Id,
            RiotMatchId = riotMatchId,
            Contenu = replay.ToJson(),
            RecuLe = _clock.GetUtcNow().UtcDateTime
        });
        return CommandResult<bool>.Ok(true);
    }

    /// <summary>Le replay de cette game, ou null si elle n'existe pas ou n'en a pas.</summary>
    public async Task<ReplayDeGameResponse?> GetAsync(int gameId)
    {
        var game = await _games.GetByIdWithParticipantsAsync(gameId);
        if (game?.RiotMatchId == null || await _games.GetContenuDuReplayAsync(game.RiotMatchId) is not { } contenu)
            return null;
        return ReplayDuCompanion.Lire(contenu).Convertir(game, await ChampionsParCleAsync());
    }

    /// <summary>Le catalogue ne sert qu'aux joueurs que leur PUUID ne désigne pas : sa panne ne cache pas le replay.</summary>
    private async Task<IReadOnlyDictionary<string, string>> ChampionsParCleAsync()
    {
        try { return (await _champions.GetAllAsync()).ToDictionary(c => c.Key, c => c.Id); }
        catch (CatalogueIndisponibleException) { return new Dictionary<string, string>(); }
    }
}

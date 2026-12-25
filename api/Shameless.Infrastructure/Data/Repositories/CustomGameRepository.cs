using Shameless.Application.Entities;
using Shameless.Application.Interfaces;
using Shameless.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Shameless.Infrastructure.Repositories;

public class CustomGameRepository : ICustomGameRepository
{
    private readonly AppDbContext _db;

    public CustomGameRepository(AppDbContext db)
    {
        _db = db;
    }

    public void Add(CustomGame game) => _db.CustomGames.Add(game);

    public Task<bool> ExisteAsync(int id) => _db.CustomGames.AnyAsync(g => g.Id == id);

    public Task<List<int>> GetIdsLanceesEntreAsync(DateTime debut, DateTime fin) =>
        _db.CustomGames
            .Where(g => g.CreatedAt >= debut && g.CreatedAt <= fin)
            .Select(g => g.Id)
            .ToListAsync();

    public Task<List<CustomGame>> GetLanceesEntreAsync(DateTime debut, DateTime fin) =>
        _db.CustomGames.AsNoTrackingWithIdentityResolution()
            .Include(g => g.Series).ThenInclude(s => s!.Games)
            .Where(g => g.CreatedAt >= debut && g.CreatedAt <= fin)
            .OrderByDescending(g => g.CreatedAt).ThenByDescending(g => g.Id)
            .ToListAsync();

    public Task<RapportCompanion?> GetRapportAsync(int id) =>
        _db.RapportsCompanion.Include(r => r.Game).SingleOrDefaultAsync(r => r.Id == id);

    public Task<RapportCompanion?> GetRapportByRiotMatchIdAsync(string riotMatchId) =>
        _db.RapportsCompanion
            .AsNoTracking()
            .Include(r => r.Game).ThenInclude(g => g.Series)
            .SingleOrDefaultAsync(r => r.RiotMatchId == riotMatchId);

    public async Task<CustomGame?> GetByIdAsync(int id)
    {
        return await _db.CustomGames.FindAsync(id);
    }

    public async Task<CustomGame?> GetByIdWithParticipantsAsync(int id)
    {
        return await _db.CustomGames
            .Include(g => g.Participants)
                .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .FirstOrDefaultAsync(g => g.Id == id);
    }

    public Task<CustomGame?> GetRecitAsync(int id) =>
        _db.CustomGames
            .Include(g => g.Participants).ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Include(g => g.Series).ThenInclude(s => s!.Games)
            .Include(g => g.Series).ThenInclude(s => s!.Players).ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .AsSplitQuery()
            .SingleOrDefaultAsync(g => g.Id == id);

    public Task<CustomGame?> GetByRiotMatchIdAsync(string riotMatchId) =>
        _db.CustomGames
            .AsNoTracking()
            .Include(g => g.Series)
            .SingleOrDefaultAsync(g => g.RiotMatchId == riotMatchId);

    public async Task AjouterReplayAsync(ReplayDeGame replay)
    {
        if (!await _db.Replays.AnyAsync(r => r.RiotMatchId == replay.RiotMatchId))
            await _db.TryAddAsync(replay);
    }

    public Task<string?> GetContenuDuReplayAsync(string riotMatchId) =>
        _db.Replays.Where(r => r.RiotMatchId == riotMatchId).Select(r => r.Contenu).SingleOrDefaultAsync();

    public async Task<List<CustomGame>> GetByMonthAsync(DateTime month)
    {
        var startOfMonth = new DateTime(month.Year, month.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var startOfNextMonth = startOfMonth.AddMonths(1);
    
        return await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Where(g => g.PlayedAt >= startOfMonth && g.PlayedAt < startOfNextMonth)
            .OrderByDescending(g => g.PlayedAt)
            .ToListAsync();
    }

    public async Task<List<CustomGame>> GetCompletedGamesOfPlayerForMonthAsync(int playerId, DateTime month)
    {
        return await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Include(g => g.Series)
            .ThenInclude(s => s!.Players) // rôle de l'Autorole, repli de la note de performance
            .Where(g => g.Status == GameStatuses.Completed
                        && g.PlayedAt.Year == month.Year
                        && g.PlayedAt.Month == month.Month
                        && g.Participants.Any(p => p.PlayerId == playerId))
            .OrderBy(g => g.PlayedAt)
            .AsSplitQuery()
            .ToListAsync();
    }

    public async Task<List<CustomGame>> GetPendingAsync()
    {
        return await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Where(g => g.Status == GameStatuses.Pending)
            .OrderByDescending(g => g.PlayedAt)
            .ToListAsync();
    }
    
    public async Task<List<CustomGame>> GetBySeriesIdAsync(int seriesId)
    {
        return await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Where(g => g.SeriesId == seriesId)
            .OrderBy(g => g.Id)
            .ToListAsync();
    }
    
    public async Task<List<CustomGameParticipant>> GetCompletedParticipationsAsync() =>
        await _db.CustomGameParticipants
            .Include(p => p.CustomGame)
            .Where(p => p.CustomGame.Status == GameStatuses.Completed)
            .ToListAsync();

    public async Task<List<CustomGame>> GetCompletedGamesOfPlayerAsync(int playerId) =>
        await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Include(g => g.Series)
            .ThenInclude(s => s!.Players) // rôle de l'Autorole, repli de la note de performance
            .Where(g => g.Status == GameStatuses.Completed && g.Participants.Any(p => p.PlayerId == playerId))
            .AsSplitQuery()
            .ToListAsync();

    public async Task<List<CustomGame>> GetCompletedGamesWithPlayersAsync() =>
        await _db.CustomGames
            .AsNoTracking()
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Where(g => g.Status == GameStatuses.Completed)
            .AsSplitQuery()
            .ToListAsync();

    public Task<List<CustomGame>> GetCompletedGamesPourLesNotesAsync() =>
        _db.CustomGames
            .AsNoTracking()
            .Where(g => g.Status == GameStatuses.Completed)
            .Select(g => new CustomGame
            {
                Id = g.Id,
                Status = g.Status,
                TeamASide = g.TeamASide,
                WinningTeam = g.WinningTeam,
                RiotMatchData = g.RiotMatchData,
                Series = g.Series == null ? null : new BestOfSeries
                {
                    Players = g.Series.Players.Select(p => new SeriesPlayer { PlayerId = p.PlayerId, Role = p.Role }).ToList()
                },
                Participants = g.Participants.Select(p => new CustomGameParticipant
                {
                    PlayerId = p.PlayerId,
                    Side = p.Side,
                    ChampionId = p.ChampionId,
                    RiotParticipantData = p.RiotParticipantData,
                    Corrections = p.Corrections.ToList(),
                    Player = new Player { MainRole = p.Player.MainRole }
                }).ToList()
            })
            .AsSplitQuery()
            .ToListAsync();

    // xmin est le numéro de la transaction qui a écrit la ligne : tout ajout ou changement l'augmente, le nombre de
    // lignes voit les suppressions. Des Joueurs, seul le rôle compte : leurs rangs sont relus souvent.
    public Task<string> GetEmpreinteDesNotesAsync() =>
        _db.Database.SqlQuery<string>($"""
            SELECT concat_ws(' ',
                (SELECT concat(count(*), '/', sum(xmin::text::bigint)) FROM custom_games),
                (SELECT concat(count(*), '/', sum(xmin::text::bigint)) FROM custom_game_participants),
                (SELECT concat(count(*), '/', sum(xmin::text::bigint)) FROM corrections_de_stats),
                (SELECT concat(count(*), '/', sum(xmin::text::bigint)) FROM series_players),
                (SELECT md5(string_agg(concat(id, main_role), ',' ORDER BY id)) FROM players)) AS "Value"
            """).SingleAsync();

    public async Task<List<CustomGame>> GetByYearMonthAsync(int year, int month)
    {
        return await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Include(g => g.Series)
            .ThenInclude(s => s!.Players) // rôle de l'Autorole, repli de la note de performance
            .Where(g => g.PlayedAt.Year == year
                        && g.PlayedAt.Month == month
                        && g.Status == GameStatuses.Completed)
            .OrderByDescending(g => g.PlayedAt)
            .ToListAsync();
    }
    
    public void Remove(CustomGame game) => _db.CustomGames.Remove(game);

    public Task<bool> TrySaveChangesAsync() => _db.TrySaveChangesAsync();
}
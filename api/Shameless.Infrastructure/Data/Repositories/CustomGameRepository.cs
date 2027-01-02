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

    public Task<bool> EstPriveeAsync(int id) =>
        _db.CustomGames.AnyAsync(g => g.Id == id && (g.Privee || (g.Series != null && g.Series.Privee)));

    public Task<List<int>> GetIdsLanceesEntreAsync(DateTime debut, DateTime fin) =>
        _db.CustomGames
            .Where(g => g.PlayedAt >= debut && g.PlayedAt <= fin)
            .Select(g => g.Id)
            .ToListAsync();

    public Task<List<CustomGame>> GetLanceesEntreAsync(DateTime debut, DateTime fin) =>
        _db.CustomGames.AsNoTrackingWithIdentityResolution()
            .Include(g => g.Series).ThenInclude(s => s!.Games)
            .Include(g => g.Participants).ThenInclude(p => p.Player)
            .Where(g => g.PlayedAt >= debut && g.PlayedAt <= fin)
            .OrderByDescending(g => g.PlayedAt).ThenByDescending(g => g.Id)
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

    public Task<CustomGame?> GetByLienPublicAsync(string lien) =>
        _db.CustomGames.AsNoTracking().Include(g => g.Series).SingleOrDefaultAsync(g => g.LienPublic == lien);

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

    public async Task<List<CustomGame>> GetCompletedGamesOfPlayerAsync(int playerId, DateTime? depuis = null) =>
        await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Include(g => g.Series)
            .ThenInclude(s => s!.Players) // rôle de l'Autorole, repli de la note de performance
            .Where(g => g.Status == GameStatuses.Completed && g.Participants.Any(p => p.PlayerId == playerId)
                        && (depuis == null || g.PlayedAt >= depuis))
            .AsSplitQuery()
            .ToListAsync();

    public async Task<List<ResultatDuJoueur>> GetResultatsDuJoueurAsync(int playerId) =>
        (await _db.CustomGameParticipants.AsNoTracking()
            .Where(p => p.PlayerId == playerId && p.CustomGame.Status == GameStatuses.Completed)
            .Select(p => new { p.CustomGameId, p.CustomGame.PlayedAt, p.CustomGame.TeamASide, p.CustomGame.WinningTeam, p.Side })
            .ToListAsync())
        .Select(p => new ResultatDuJoueur(p.CustomGameId, p.PlayedAt,
            p.WinningTeam != null && p.WinningTeam == new CustomGame { TeamASide = p.TeamASide }.EquipeOn(p.Side)))
        .ToList();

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
                    Id = p.Id, // départage deux notes égales, comme sur la page de la game
                    PlayerId = p.PlayerId,
                    Side = p.Side,
                    Role = p.Role,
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

    public async Task<List<CustomGame>> GetTermineesEntreAsync(DateTime debut, DateTime fin)
    {
        return await _db.CustomGames
            .Include(g => g.Participants)
            .ThenInclude(p => p.Player).ThenInclude(p => p.User)
            .Include(g => g.Series)
            .ThenInclude(s => s!.Players) // rôle de l'Autorole, repli de la note de performance
            .Where(g => g.PlayedAt >= debut
                        && g.PlayedAt < fin
                        && g.Status == GameStatuses.Completed)
            .OrderByDescending(g => g.PlayedAt)
            .ToListAsync();
    }
    
    public void Remove(CustomGame game) => _db.CustomGames.Remove(game);

    public Task<bool> TrySaveChangesAsync() => _db.TrySaveChangesAsync();
}
using Microsoft.EntityFrameworkCore;
using Shameless.Application.Clips;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Infrastructure.Data.Repositories;

public sealed class ClipRepository : IClipRepository
{
    private readonly AppDbContext _db;

    public ClipRepository(AppDbContext db) => _db = db;

    public void Add(Clip clip) => _db.Clips.Add(clip);

    public void Remove(Clip clip) => _db.Clips.Remove(clip);

    public async Task<Clip?> GetAsync(int id)
    {
        var clip = await _db.Clips.SingleOrDefaultAsync(c => c.Id == id);
        if (clip is not null) await AvecPrenomsAsync([clip]);
        return clip;
    }

    public Task<Clip?> GetByAttachmentIdAsync(long discordAttachmentId) =>
        _db.Clips.AsNoTracking().SingleOrDefaultAsync(c => c.DiscordAttachmentId == discordAttachmentId);

    public async Task<List<Clip>> GetDeLaGameAsync(int gameId) =>
        await AvecPrenomsAsync(await _db.Clips.AsNoTracking().Where(c => c.GameId == gameId).OrderBy(c => c.PublieLe).ThenBy(c => c.Id).ToListAsync());

    public async Task<List<Clip>> GetSansGameAsync() =>
        await AvecPrenomsAsync(await _db.Clips.AsNoTracking().Where(c => c.GameId == null).OrderBy(c => c.PublieLe).ThenBy(c => c.Id).ToListAsync());

    public async Task<(List<Clip> Clips, int Total)> ListerAsync(FiltreDesClips filtre, int page, int taille)
    {
        var requete = _db.Clips.AsNoTrackingWithIdentityResolution().AsQueryable();
        if (!string.IsNullOrWhiteSpace(filtre.Auteur))
        {
            var morceau = $"%{filtre.Auteur.Trim()}%";
            requete = requete.Where(c => EF.Functions.ILike(c.AuteurNom, morceau)
                || _db.Users.Any(u => u.DiscordId == c.AuteurDiscordId && u.Player != null && EF.Functions.ILike(u.Player.Prenom, morceau)));
        }
        if (filtre.SansGame is { } sansGame)
            requete = requete.Where(c => (c.GameId == null) == sansGame);
        if (filtre.Masques is { } masques)
            requete = requete.Where(c => c.MasqueDuFond == masques);
        if (filtre is { SoireeDebut: { } debut, SoireeFin: { } fin })
            requete = requete.Where(c =>
                (c.Game != null ? c.Game.CreatedAt : c.PublieLe) >= debut &&
                (c.Game != null ? c.Game.CreatedAt : c.PublieLe) < fin);

        var total = await requete.CountAsync();
        var clips = await requete
            .Include(c => c.Game).ThenInclude(g => g!.Series).ThenInclude(s => s!.Games)
            .OrderByDescending(c => c.PublieLe).ThenByDescending(c => c.Id)
            .Skip((page - 1) * taille).Take(taille)
            .ToListAsync();
        return (await AvecPrenomsAsync(clips), total);
    }

    public async Task<List<Clip>> GetDuFondAuHasardAsync(int limite) =>
        await AvecPrenomsAsync(await _db.Clips.AsNoTracking().Where(c => !c.MasqueDuFond).OrderBy(_ => EF.Functions.Random()).Take(limite).ToListAsync());

    /// <summary>Le prénom de chaque auteur lié à un Joueur : relu ici plutôt que gardé au dépôt, il suit les liens faits après coup.</summary>
    private async Task<List<Clip>> AvecPrenomsAsync(List<Clip> clips)
    {
        var auteurs = clips.Select(c => c.AuteurDiscordId).Distinct().ToList();
        var prenoms = await _db.Users.Where(u => u.Player != null && auteurs.Contains(u.DiscordId))
            .Select(u => new { u.DiscordId, u.Player!.Prenom })
            .ToDictionaryAsync(u => u.DiscordId, u => u.Prenom);
        clips.ForEach(c => c.AuteurPrenom = prenoms.GetValueOrDefault(c.AuteurDiscordId));
        return clips;
    }

    public Task<bool> TrySaveChangesAsync() => _db.TrySaveChangesAsync();
}

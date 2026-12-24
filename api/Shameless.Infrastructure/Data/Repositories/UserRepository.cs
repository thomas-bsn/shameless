using Shameless.Application.DTOs.Users;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Shameless.Infrastructure.Data.Repositories;

public class UserRepository : IUserRepository
{
    private readonly AppDbContext _db;

    public UserRepository(AppDbContext db) => _db = db;

    public async Task<UserDto?> GetByDiscordIdAsync(long discordId)
    {
        var user = await _db.Users.AsNoTracking().Include(u => u.Player).OrderBy(u => u.Id).FirstOrDefaultAsync(u => u.DiscordId == discordId);
        return user == null ? null : ToDto(user);
    }

    public async Task<UserDto> CreateAsync(long discordId, string? username, string? avatarUrl)
    {
        var user = new User
        {
            DiscordId = discordId,
            DiscordUsername = username,
            DiscordAvatarUrl = avatarUrl
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return ToDto(user);
    }

    public async Task<UserDto> SignInAsync(long discordId, string? username, string? avatarUrl, string? bannerUrl, string? bannerColor) =>
        (await EnregistrerAsync(discordId, createIfMissing: true, user =>
        {
            user.DiscordUsername = username;
            user.DiscordAvatarUrl = avatarUrl;
            user.BannerUrl = bannerUrl;
            user.BannerColor = bannerColor;
        }))!;

    public async Task<bool> ChoisirImageAsync(long discordId, PartieDuProfil partie, string? choix, byte[]? contenu)
    {
        var user = await _db.Users.OrderBy(u => u.Id).FirstOrDefaultAsync(u => u.DiscordId == discordId);
        if (user is null) return false;

        _db.ImagesDeProfil.RemoveRange(await _db.ImagesDeProfil.Where(i => i.UserId == user.Id && i.Partie == partie).ToListAsync());
        if (contenu is not null)
        {
            var image = new ImageDeProfil { Id = Guid.NewGuid(), UserId = user.Id, Partie = partie, Contenu = contenu };
            _db.ImagesDeProfil.Add(image);
            // L'API est servie sous /api par le proxy de l'Instance.
            choix = $"/api/profil/images/{image.Id}";
        }
        if (partie == PartieDuProfil.Photo) user.PhotoChoisie = choix;
        else user.BanniereChoisie = choix;
        await _db.SaveChangesAsync();
        return true;
    }

    public Task<byte[]?> LireImageAsync(Guid id) =>
        _db.ImagesDeProfil.Where(i => i.Id == id).Select(i => i.Contenu).FirstOrDefaultAsync();

    public async Task<List<UserDto>> ListAsync() =>
        (await _db.Users.AsNoTracking().Include(u => u.Player).OrderBy(u => u.DiscordUsername).ThenBy(u => u.Id).ToListAsync()).Select(ToDto).ToList();

    public async Task<List<UserDto>> ListByRoleAsync(UserRole role) =>
        (await _db.Users.AsNoTracking().Include(u => u.Player).Where(u => u.Role == role).OrderBy(u => u.Id).ToListAsync()).Select(ToDto).ToList();

    public Task<UserDto?> SetRoleAsync(long discordId, UserRole role, string promotedBy, DateTime promotedAt, bool createIfMissing) =>
        EnregistrerAsync(discordId, createIfMissing, user =>
        {
            user.Role = role;
            user.PromotedBy = role == UserRole.Utilisateur ? null : promotedBy;
            user.PromotedAt = role == UserRole.Utilisateur ? null : promotedAt;
        });

    /// <summary>
    /// Applique le changement à la ligne de l'identifiant Discord, en la créant si besoin. Si une commande
    /// simultanée crée la ligne entre la lecture et l'écriture, l'unicité de <c>discord_id</c> refuse
    /// l'insertion : on relit la ligne existante et on lui applique le changement.
    /// </summary>
    private async Task<UserDto?> EnregistrerAsync(long discordId, bool createIfMissing, Action<User> appliquer)
    {
        const int Tentatives = 3;
        for (var essai = 1; ; essai++)
        {
            var user = await _db.Users.Include(u => u.Player).OrderBy(u => u.Id).FirstOrDefaultAsync(u => u.DiscordId == discordId);
            if (user is null)
            {
                if (!createIfMissing) return null;
                user = new User { DiscordId = discordId };
                _db.Users.Add(user);
            }

            appliquer(user);
            if (await _db.TrySaveChangesAsync()) return ToDto(user);

            _db.ChangeTracker.Clear();
            if (essai == Tentatives)
                throw new InvalidOperationException($"Impossible d'enregistrer l'Utilisateur {discordId} : conflits répétés.");
        }
    }

    public async Task<RetraitDuDernierResult> DemoteSuperadminAsync(long discordId)
    {
        // Une seule instruction : le décompte des Superadministrateurs et le retrait ne peuvent pas être séparés.
        var retires = await _db.Users
            .Where(u => u.DiscordId == discordId && u.Role == UserRole.Superadministrateur
                        && _db.Users.Count(s => s.Role == UserRole.Superadministrateur) > 1)
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.Role, UserRole.Utilisateur)
                .SetProperty(u => u.PromotedBy, (string?)null)
                .SetProperty(u => u.PromotedAt, (DateTime?)null));
        if (retires > 0) return RetraitDuDernierResult.Retire;

        return await _db.Users.AnyAsync(u => u.DiscordId == discordId && u.Role == UserRole.Superadministrateur)
            ? RetraitDuDernierResult.Dernier
            : RetraitDuDernierResult.PasSuperadmin;
    }

    private static UserDto ToDto(User u) => new()
    {
        Id = u.Id,
        DiscordId = u.DiscordId,
        DiscordUsername = u.DiscordUsername,
        AvatarUrl = u.Photo(u.Player?.IconeRiotUrl),
        DiscordAvatarUrl = u.DiscordAvatarUrl,
        IconeRiotUrl = u.Player?.IconeRiotUrl,
        BanniereAffichee = u.BanniereAffichee,
        ImagesChoisies = u.PhotoChoisie != null || u.BanniereChoisie != null,
        BannerUrl = u.BannerUrl,
        BannerColor = u.BannerColor,
        Role = u.Role,
        PlayerId = u.PlayerId,
        PromotedBy = u.PromotedBy,
        PromotedAt = u.PromotedAt
    };
}

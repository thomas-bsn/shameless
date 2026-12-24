using Shameless.Application.DTOs.Users;
using Shameless.Application.Entities;

namespace Shameless.Application.Interfaces;

public interface IUserRepository
{
    Task<UserDto?> GetByDiscordIdAsync(long discordId);
    Task<UserDto> CreateAsync(long discordId, string? username, string? avatarUrl);

    /// <summary>Première connexion : crée la ligne ; ensuite met à jour pseudo, photo et bannière.</summary>
    Task<UserDto> SignInAsync(long discordId, string? username, string? avatarUrl, string? bannerUrl, string? bannerColor);

    /// <summary>
    /// Enregistre l'image choisie pour une partie du profil, à la place de la précédente : <paramref name="contenu"/> pour
    /// une image envoyée, sinon <paramref name="choix"/> (null : le réglage de départ). False si l'Utilisateur n'existe pas.
    /// </summary>
    Task<bool> ChoisirImageAsync(long discordId, PartieDuProfil partie, string? choix, byte[]? contenu);

    Task<byte[]?> LireImageAsync(Guid id);

    Task<List<UserDto>> ListAsync();
    Task<List<UserDto>> ListByRoleAsync(UserRole role);

    /// <summary>
    /// Donne ce rôle avec la mention de promotion (effacée pour le rôle utilisateur). Crée la ligne si
    /// l'Utilisateur ne s'est jamais connecté et que <paramref name="createIfMissing"/> le permet.
    /// </summary>
    Task<UserDto?> SetRoleAsync(long discordId, UserRole role, string promotedBy, DateTime promotedAt, bool createIfMissing);

    /// <summary>Remet un Superadministrateur au rang d'utilisateur, sauf s'il est le dernier (une seule instruction SQL).</summary>
    Task<RetraitDuDernierResult> DemoteSuperadminAsync(long discordId);
}

public enum RetraitDuDernierResult { Retire, PasSuperadmin, Dernier }

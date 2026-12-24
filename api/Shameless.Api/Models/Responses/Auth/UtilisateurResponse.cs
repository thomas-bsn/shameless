using Shameless.Application.DTOs.Users;
using Shameless.Application.Entities;

namespace Shameless.Api.Models.Responses.Auth;

/// <summary>Un Utilisateur et son rôle ; <c>PromotedBy</c> et <c>PromotedAt</c> disent d'où vient le droit (« promu par X, le JJ/MM/AAAA ») ; <c>PlayerId</c>, le Joueur auquel il est lié ; <c>ImagesChoisies</c>, s'il a choisi une photo ou une bannière sur le site.</summary>
public sealed record UtilisateurResponse(
    string DiscordUserId,
    string? Username,
    string? AvatarUrl,
    UserRole Role,
    string? PromotedBy,
    DateTime? PromotedAt,
    int? PlayerId,
    bool ImagesChoisies)
{
    public static UtilisateurResponse From(UserDto u) =>
        new(u.DiscordId.ToString(), u.DiscordUsername, u.AvatarUrl, u.Role, u.PromotedBy, u.PromotedAt, u.PlayerId, u.ImagesChoisies);
}

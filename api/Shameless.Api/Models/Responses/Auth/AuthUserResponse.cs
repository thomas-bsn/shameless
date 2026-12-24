using Shameless.Application.Entities;

namespace Shameless.Api.Models.Responses.Auth;

/// <param name="AvatarUrl">La photo montrée : celle choisie sur le site, sinon l'icône Riot du Joueur lié, sinon celle de Discord.</param>
/// <param name="BannerUrl">La bannière de Discord.</param>
/// <param name="BanniereChoisieUrl">La bannière choisie sur le site ; null sans choix.</param>
/// <param name="IconeRiotUrl">L'icône du compte Riot du Joueur lié ; null sans Joueur ou tant que Riot ne l'a pas donnée.</param>
public sealed record AuthUserResponse(
    bool Valid,
    string? DiscordUserId,
    string? Username,
    string? AvatarUrl,
    bool IsAdmin,
    UserRole Role,
    string? BannerUrl,
    string? BannerColor,
    string? DiscordAvatarUrl,
    string? BanniereChoisieUrl,
    string? IconeRiotUrl
);

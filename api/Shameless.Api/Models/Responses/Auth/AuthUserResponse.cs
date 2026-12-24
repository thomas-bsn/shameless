using Shameless.Application.Entities;

namespace Shameless.Api.Models.Responses.Auth;

/// <param name="AvatarUrl">La photo montrée : celle choisie sur le site, sinon celle de Discord.</param>
/// <param name="BannerUrl">La bannière de Discord.</param>
/// <param name="BanniereChoisieUrl">La bannière choisie sur le site ; null sans choix.</param>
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
    string? BanniereChoisieUrl
);

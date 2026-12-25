using Microsoft.AspNetCore.Authorization;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Api.Auth;

public static class Policies
{
    public const string Admin = "Admin";
    public const string Superadmin = "Superadmin";
}

/// <summary>Admin = Administrateur ou Superadministrateur en base, relu à chaque requête (ADR 0017).</summary>
/// <param name="SuperadminSeulement">Un simple Administrateur ne suffit pas.</param>
public sealed record AdminRequirement(bool SuperadminSeulement = false) : IAuthorizationRequirement;

public sealed class AdminHandler(IUserRepository users) : AuthorizationHandler<AdminRequirement>
{
    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context, AdminRequirement requirement)
    {
        if (context.User.DiscordIdOrNull() is not { } discordId) return;

        var user = await users.GetByDiscordIdAsync(discordId);
        if (user?.Role == UserRole.Superadministrateur || (user?.Role == UserRole.Administrateur && !requirement.SuperadminSeulement))
            context.Succeed(requirement);
    }
}

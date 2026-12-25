using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using Shameless.Application.Clips;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Api.Auth;

public static class Policies
{
    public const string Admin = "Admin";
    public const string Superadmin = "Superadmin";

    /// <summary>Une lecture ouverte aux visiteurs quand le site est public (ADR 0027). Jamais sur un secret ni une commande.</summary>
    public const string Lecture = "Lecture";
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

public sealed record LectureRequirement : IAuthorizationRequirement;

public sealed class LectureHandler(IOptions<InstanceOptions> instance) : AuthorizationHandler<LectureRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, LectureRequirement requirement)
    {
        if (instance.Value.SitePublic || context.User.Identity?.IsAuthenticated == true) context.Succeed(requirement);
        return Task.CompletedTask;
    }
}

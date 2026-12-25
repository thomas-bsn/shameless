using Shameless.Application.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Shameless.Application.Clips;

namespace Shameless.Api.Controllers;

/// <summary>Ce que le site doit savoir de l'Instance avant toute connexion (ADR 0027).</summary>
/// <param name="SitePublic">Un visiteur lit le site sans se connecter.</param>
/// <param name="FondEnClips">Les Clips passent en fond de « Ce soir », sinon des illustrations.</param>
/// <param name="Theme">La tenue de saison du site.</param>
public sealed record InstanceResponse(bool SitePublic, bool FondEnClips, ThemeDuSite Theme);

[ApiController]
[Route("instance")]
[AllowAnonymous]
public sealed class InstanceController(IOptions<InstanceOptions> instance) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<InstanceResponse>(StatusCodes.Status200OK)]
    public InstanceResponse Lire() => new(instance.Value.SitePublic, instance.Value.FondEnClips, instance.Value.Theme);
}

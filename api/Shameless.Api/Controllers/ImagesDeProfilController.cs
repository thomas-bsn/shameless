using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Auth;
using Shameless.Api.Extensions;
using Shameless.Api.Models.Requests;
using Shameless.Application.Discord;
using Shameless.Application.Entities;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>La photo et la bannière choisies par un Utilisateur, pour lui-même. Un Administrateur peut les retirer.</summary>
[ApiController]
public sealed class ImagesDeProfilController(ImagesDeProfilService images) : ControllerBase
{
    /// <summary>Choisit sa photo ou sa bannière : son icône Riot (photo seulement), celle de Discord, un champion et son skin, ou une image envoyée.</summary>
    [HttpPut("profil/images/{partie}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Choisir(PartieDuProfil partie, [FromBody] ChoixDImageRequest choix, CancellationToken ct)
    {
        var result = await images.ChoisirAsync(
            User.DiscordIdOrNull()!.Value, partie, choix.Source, choix.ChampionId, choix.Skin, choix.Image, ct);
        return result.IsOk ? NoContent() : this.Refusal(result);
    }

    /// <summary>
    /// Une image envoyée. Lisible sans session, comme les photos Discord : les pages ouvertes par un lien montrent les
    /// joueurs. Une nouvelle image a un nouvel id : le navigateur peut garder celle-ci.
    /// </summary>
    [HttpGet("profil/images/{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Lire(Guid id)
    {
        if (await images.LireAsync(id) is not { } contenu)
            return Problem(statusCode: StatusCodes.Status404NotFound, detail: "Cette image n'existe plus.");
        Response.Headers.CacheControl = "public, max-age=86400";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(contenu, "image/jpeg");
    }

    /// <summary>Retire la photo et la bannière choisies par un Utilisateur : son profil revient au réglage de départ.</summary>
    [HttpDelete("utilisateurs/{discordId}/images")]
    [Authorize(Policy = Policies.Admin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Retirer(string discordId) =>
        DiscordId.Lire(discordId) is { } id && await images.RetirerAsync(id.Valeur)
            ? NoContent()
            : Problem(statusCode: StatusCodes.Status404NotFound, detail: "Cet utilisateur ne s'est jamais connecté à Shameless.");
}

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Auth;
using Shameless.Api.Extensions;
using Shameless.Application.Interfaces;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>
/// L'onglet Admin > Bot (ADR 0024) : un Administrateur lit l'état et la santé d'Uchuu ; seul un
/// Superadministrateur le lie ou le délie.
/// </summary>
[ApiController]
[Route("administration/bot")]
[Authorize(Policy = Policies.Admin)]
public sealed class AdministrationBotController(LiaisonBotService liaison, IBotDiscord bot) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<EtatDeLaLiaison>(StatusCodes.Status200OK)]
    public Task<EtatDeLaLiaison> Etat() => liaison.GetEtatAsync();

    /// <summary>Interroge le bot. Un bot en panne répond 200 avec son problème ; 503 si aucun bot n'est lié.</summary>
    [HttpGet("sante")]
    [ProducesResponseType<SanteDuBot>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public Task<SanteDuBot> Sante(CancellationToken ct) => bot.GetSanteAsync(ct);

    /// <summary>Un code à coller dans Uchuu, valable 10 minutes et une seule fois. Il annule le précédent.</summary>
    [HttpPost("code")]
    [Authorize(Policy = Policies.Superadmin)]
    [ProducesResponseType<CodeDeLiaison>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<CodeDeLiaison>> CreerCode()
    {
        var result = await liaison.CreerCodeAsync();
        return result.IsOk ? result.Value! : this.Refusal(result);
    }

    /// <summary>Oublie la liaison faite par code ; les variables d'environnement, s'il y en a, reprennent.</summary>
    [HttpDelete]
    [Authorize(Policy = Policies.Superadmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delier()
    {
        await liaison.DelierAsync();
        return NoContent();
    }
}

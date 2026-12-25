using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Auth;
using Shameless.Api.Extensions;
using Shameless.Api.Models.Requests;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>
/// L'onglet Admin > Réglages (ADR 0025) : un Administrateur lit, seul un Superadministrateur change. La clé Riot
/// n'est jamais renvoyée.
/// </summary>
[ApiController]
[Route("administration/reglages")]
[Authorize(Policy = Policies.Admin)]
public sealed class ReglagesInstanceController(ReglagesInstanceService reglages) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<ReglagesDeLInstance>(StatusCodes.Status200OK)]
    public Task<ReglagesDeLInstance> Lire() => reglages.GetAsync();

    /// <summary>Remplace tous les réglages, hors clé Riot. Un champ null revient à la variable ou à la valeur par défaut.</summary>
    [HttpPut]
    [Authorize(Policy = Policies.Superadmin)]
    [ProducesResponseType<ReglagesDeLInstance>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<ReglagesDeLInstance>> Modifier(ReglagesVoulus voulus) =>
        Reponse(await reglages.ModifierAsync(voulus));

    /// <summary>Demande à Riot si la clé en place marche.</summary>
    [HttpGet("cle-riot/sante")]
    [ProducesResponseType<SanteDeLaCleRiot>(StatusCodes.Status200OK)]
    public Task<SanteDeLaCleRiot> VerifierCle() => reglages.VerifierCleEnPlaceAsync();

    /// <summary>Teste la clé auprès de Riot, puis l'enregistre. 400 si Riot la refuse, 503 s'il ne peut pas répondre.</summary>
    [HttpPut("cle-riot")]
    [Authorize(Policy = Policies.Superadmin)]
    [ProducesResponseType<ReglagesDeLInstance>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<ReglagesDeLInstance>> EnregistrerCle(CleRiotRequest request) =>
        Reponse(await reglages.EnregistrerCleAsync(request.Cle));

    /// <summary>Retire la clé : l'actualisation des joueurs s'arrête.</summary>
    [HttpDelete("cle-riot")]
    [Authorize(Policy = Policies.Superadmin)]
    [ProducesResponseType<ReglagesDeLInstance>(StatusCodes.Status200OK)]
    public Task<ReglagesDeLInstance> RetirerCle() => reglages.RetirerCleAsync();

    /// <summary>Revient à la clé de la variable d'environnement.</summary>
    [HttpPost("cle-riot/variable")]
    [Authorize(Policy = Policies.Superadmin)]
    [ProducesResponseType<ReglagesDeLInstance>(StatusCodes.Status200OK)]
    public Task<ReglagesDeLInstance> ReprendreLaVariable() => reglages.ReprendreLaVariableAsync();

    private ActionResult<ReglagesDeLInstance> Reponse(CommandResult<ReglagesDeLInstance> result) =>
        result.IsOk ? result.Value! : this.Refusal(result);
}

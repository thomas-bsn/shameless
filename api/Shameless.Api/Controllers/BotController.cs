using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Shameless.Api.Auth;
using Shameless.Api.Extensions;
using Shameless.Api.Models.Requests.Series;
using Shameless.Application.Bot;
using Shameless.Application.Clips;
using Shameless.Application.Cost;
using Shameless.Application.Interfaces;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>
/// Les routes du bot Discord de l'Instance, ouvertes par sa clé et par elle seule (identité machine
/// bot → API, ADR 0013). Seules les opérations dont le bot a besoin y figurent.
/// </summary>
[ApiController]
[Route("bot")]
[AccesParBot]
[Tags("Bot")]
public sealed class BotController : ControllerBase
{
    private readonly CustomGameService _games;
    private readonly LiensAccesService _liens;

    public BotController(CustomGameService games, LiensAccesService liens)
    {
        _games = games;
        _liens = liens;
    }

    /// <summary>Le bot vérifie qu'il joint l'API et que sa clé est la bonne, et lit les limites à suivre.</summary>
    [HttpGet("sante")]
    [ProducesResponseType<SantePourLeBot>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    public SantePourLeBot Sante([FromServices] IOptions<ClipsOptions> clips) => new("ok", clips.Value.MaxFileSizeBytes);

    /// <summary>
    /// Le DM du Lien capitaine de l'Équipe ("A" | "B") est parti (<c>captain_link</c>). L'organisateur le voit sur
    /// l'Écran de préparation, sauf si le lien ou le Capitaine a changé depuis.
    /// </summary>
    [HttpPost("series/{id:int}/liens-capitaine/{equipe}/dm-envoye")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> DmEnvoye(int id, string equipe)
    {
        var result = await _liens.RendreCompteDuDmAsync(id, equipe, raisonDeLEchec: null);
        return result.IsOk ? NoContent() : this.Refusal(result);
    }

    /// <summary>
    /// Le DM du Lien capitaine de l'Équipe ("A" | "B") n'est pas parti (<c>captain_link</c>) : compte Discord
    /// non lié, DM fermé… L'organisateur le voit sur l'Écran de préparation et copie le lien à la main.
    /// </summary>
    [HttpPost("series/{id:int}/liens-capitaine/{equipe}/dm-echec")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> EchecDm(int id, string equipe, EchecDmRequest request)
    {
        var result = await _liens.RendreCompteDuDmAsync(id, equipe, request.Raison);
        return result.IsOk ? NoContent() : this.Refusal(result);
    }

    /// <summary>
    /// Une game, en attente ou terminée, avec ses dix joueurs et l'ID Discord de leur compte lié :
    /// le contexte des votes et pronostics proposés par le bot.
    /// </summary>
    [HttpGet("games/{id:int}")]
    [ProducesResponseType<GameDuBot>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<GameDuBot>> GetGame(int id) =>
        await _games.GetPourLeBotAsync(id) is { } game
            ? game
            : Problem(statusCode: StatusCodes.Status404NotFound, detail: "Cette game n'existe pas.");

    /// <summary>
    /// Le tier de cost de chaque Compte Discord lié à un Joueur. Le bot relit cette liste et y aligne les rôles du
    /// serveur : un compte absent n'est plus lié et perd son rôle.
    /// </summary>
    [HttpGet("costs")]
    [ProducesResponseType<List<CostDuBot>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    public async Task<List<CostDuBot>> GetCosts([FromServices] IPlayerRepository players) =>
        (await players.GetCostsParDiscordAsync())
            .Select(c => new CostDuBot(c.Key.ToString(CultureInfo.InvariantCulture), ReglesDuCost.TierDuCost(c.Value)))
            .ToList();
}

/// <param name="TailleMaxClipOctets">La taille maximale d'un clip en vigueur (ADR 0025).</param>
public sealed record SantePourLeBot(string Status, long TailleMaxClipOctets);

/// <param name="Tier">D, C, B, A, S ou SS, arrondi comme sur le site.</param>
public sealed record CostDuBot(string DiscordId, string Tier);

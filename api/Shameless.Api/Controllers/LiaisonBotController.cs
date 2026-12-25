using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Models.Requests;
using Shameless.Api.Models.Responses;
using Shameless.Application.Bot;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>L'échange du code de liaison par Uchuu (ADR 0024). Public : le code à usage unique est la preuve.</summary>
[ApiController]
[Route("liaison-bot")]
[AllowAnonymous]
[Tags("Bot")]
public sealed class LiaisonBotController(LiaisonBotService liaison, ReglagesDuBot reglages) : ControllerBase
{
    [HttpPost]
    [ProducesResponseType<LiaisonBotResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    public async Task<ActionResult<LiaisonBotResponse>> Echanger(LiaisonBotRequest request)
    {
        if (AdresseDuBot.Lire(request.BotUrl) is not { } botUrl)
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                detail: "botUrl doit être une adresse https:// sans chemin, par exemple https://bot.example.org (http:// seulement sur localhost ou un réseau privé).");

        return await liaison.EchangerAsync(request.Code, botUrl) is { } secrets
            ? new LiaisonBotResponse(secrets.BotApiKey, secrets.WebhookSecret, secrets.BotToApiKey, reglages.WebUrl)
            : Problem(statusCode: StatusCodes.Status401Unauthorized,
                detail: "Ce code est faux, expiré ou déjà utilisé : crée un nouveau code dans Shameless, Admin > Bot.");
    }
}

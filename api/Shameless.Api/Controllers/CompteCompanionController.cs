using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Shameless.Api.Auth;
using Shameless.Api.Models.Requests.Companion;
using Shameless.Application.Interfaces;
using Shameless.Application.Services;
using Shameless.Infrastructure.Options;

namespace Shameless.Api.Controllers;

/// <summary>Un jeton d'accès pour le Companion.</summary>
public sealed record JetonCompanionResponse(string Jeton);

/// <summary>
/// La connexion du Companion avec Discord (ADR 0028). Le navigateur s'ouvre sur <see cref="Connecter"/>, le Companion échange
/// le billet reçu contre un jeton, puis demande sa Série avec.
/// </summary>
[ApiController]
[AllowAnonymous]
public sealed partial class CompteCompanionController(
    JetonsCompanion jetons, CompteCompanionService comptes, IPlayerService joueurs, IOptions<DiscordOAuthOptions> discord) : ControllerBase
{
    /// <summary>
    /// Ouverte dans le navigateur par le Companion : connecte la personne avec Discord si elle ne l'est pas, puis rend un billet
    /// au Companion, qui écoute sur ce PC. L'adresse de retour est toujours 127.0.0.1.
    /// </summary>
    [HttpGet("auth/companion")]
    [ApiExplorerSettings(IgnoreApi = true)]
    public IActionResult Connecter([FromQuery] int port, [FromQuery] string? defi, [FromQuery] string? etat)
    {
        if (port is < 1024 or > 65535 || !Aleatoire().IsMatch(defi ?? "") || !Aleatoire().IsMatch(etat ?? ""))
            return Problem(statusCode: StatusCodes.Status400BadRequest, detail: "Cette page s'ouvre depuis le Companion.");

        if (User.DiscordIdOrNull() is { } discordId)
            return Redirect($"http://127.0.0.1:{port}/?etat={etat}&billet={Uri.EscapeDataString(jetons.CreerBillet(discordId, defi!))}");

        // L'API ne connaît pas son préfixe public (/api) : il se lit dans l'adresse de retour donnée à Discord.
        var ici = new Uri(new Uri(discord.Value.RedirectUri), "../companion").AbsolutePath;
        var connexion = new Uri(new Uri(discord.Value.RedirectUri), "login").AbsolutePath;
        return Redirect($"{connexion}?returnUrl={Uri.EscapeDataString($"{ici}?port={port}&defi={defi}&etat={etat}")}");
    }

    /// <summary>Échange le billet du navigateur contre un jeton valable un an. Billet expiré ou secret faux : 401.</summary>
    [HttpPost("companion/jeton")]
    [ProducesResponseType<JetonCompanionResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    public ActionResult<JetonCompanionResponse> Echanger(JetonCompanionRequest request) =>
        jetons.Echanger(request.Billet, request.Secret) is { } jeton ? new JetonCompanionResponse(jeton) : AReconnecter();

    /// <summary>
    /// Avec le jeton : lie l'Utilisateur au Joueur du compte LoL ouvert s'il n'est lié à personne et que ce Joueur n'a pas de
    /// Discord, et rend le code de la Série en cours où il joue.
    /// </summary>
    [HttpPost("companion/moi")]
    [ProducesResponseType<CompteDuCompanion>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    public async Task<ActionResult<CompteDuCompanion>> Moi(CompteCompanionRequest request) =>
        jetons.DiscordId(Request) is { } id && await comptes.LireAsync(id, request.Puuid, request.Lier) is { } compte ? compte : AReconnecter();

    /// <summary>Avec le jeton : « ce n'est pas moi », le lien que le Companion vient de faire est retiré.</summary>
    [HttpDelete("companion/moi/lien")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    public async Task<IActionResult> Delier()
    {
        if (jetons.DiscordId(Request) is not { } id) return AReconnecter();
        await joueurs.UnlinkPlayerAsync(id.ToString());
        return NoContent();
    }

    private ObjectResult AReconnecter() =>
        Problem(statusCode: StatusCodes.Status401Unauthorized, detail: "Le Companion doit se reconnecter avec Discord.");

    /// <summary>32 octets au hasard ou un SHA-256, en base64url.</summary>
    [GeneratedRegex("^[A-Za-z0-9_-]{43}$")]
    private static partial Regex Aleatoire();
}

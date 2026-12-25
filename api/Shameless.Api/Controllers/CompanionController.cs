using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Auth;
using Shameless.Api.Extensions;
using Shameless.Api.Models.Requests.Companion;
using Shameless.Api.Models.Responses.Companion;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>
/// Le code Companion d'une Série. L'organisateur connecté le lit et le renouvelle ; le Companion le
/// résout sans connexion en sa Série et y envoie les rapports de fin de game.
/// </summary>
[ApiController]
public sealed class CompanionController : ControllerBase
{
    private readonly CodeCompanionService _codes;
    private readonly RapportsCompanionService _rapports;
    private readonly ReplaysService _replays;

    private readonly RolesService _roles;
    private readonly PresenceCompanionService _presence;
    private readonly IPlayerRepository _players;

    public CompanionController(CodeCompanionService codes, RapportsCompanionService rapports, RolesService roles,
        PresenceCompanionService presence, IPlayerRepository players, ReplaysService replays)
    {
        _replays = replays;
        _presence = presence;
        _players = players;
        _roles = roles;
        _codes = codes;
        _rapports = rapports;
    }

    /// <summary>Le code Companion de la Série, à saisir dans le Companion.</summary>
    [HttpGet("series/{id:int}/code-companion")]
    [ProducesResponseType<CodeCompanionResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<CodeCompanionResponse>> Get(int id)
    {
        var result = await _codes.GetAsync(id);
        if (!result.IsOk) return this.Refusal(result);

        return CodeCompanionResponse.From(result.Value!);
    }

    /// <summary>Renouvelle le code Companion d'une Série en cours : l'ancien est refusé.</summary>
    [HttpPost("series/{id:int}/code-companion/renouveler")]
    [ProducesResponseType<CodeCompanionResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<CodeCompanionResponse>> Renouveler(int id)
    {
        var result = await _codes.RenouvelerAsync(id);
        if (!result.IsOk) return this.Refusal(result);

        return CodeCompanionResponse.From(result.Value!);
    }

    /// <summary>
    /// Sans connexion : les pseudos Discord du Superadministrateur et des Administrateurs, à qui le
    /// Companion fait donner le Fichier de Rapport quand l'envoi échoue (ADR 0020). Rien d'autre n'est
    /// exposé : ni identifiant, ni photo.
    /// </summary>
    [HttpGet("companion/administrateurs")]
    [AllowAnonymous]
    [ProducesResponseType<AdministrateursDuCompanionResponse>(StatusCodes.Status200OK)]
    public async Task<AdministrateursDuCompanionResponse> Administrateurs()
    {
        var pseudos = (await _roles.ListAsync())
            .Where(u => !string.IsNullOrWhiteSpace(u.DiscordUsername))
            .ToList();
        List<string> De(UserRole role) =>
            pseudos.Where(u => u.Role == role).Select(u => u.DiscordUsername!).OrderBy(p => p, StringComparer.OrdinalIgnoreCase).ToList();
        return new AdministrateursDuCompanionResponse(De(UserRole.Superadministrateur), De(UserRole.Administrateur));
    }

    /// <summary>
    /// Sans connexion : la Série d'un code Companion, pour que le Companion confirme à quoi il est
    /// associé. Code inconnu, renouvelé ou de Série terminée : 404.
    /// </summary>
    [HttpGet("companion/{code}")]
    [AccesParCodeCompanion]
    [ProducesResponseType<SerieDuCompanionResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public ActionResult<SerieDuCompanionResponse> Resoudre(string code) =>
        SerieDuCompanionResponse.From(this.SerieDuCodeCompanion());

    /// <summary>
    /// Sans connexion : le rapport de fin de game du Companion. Si les joueurs détectés sont les
    /// participants de la game en attente de la Série du code (Remplacements compris), chacun sur son
    /// Side, la game est terminée avec le vainqueur du rapport, comme une saisie manuelle, et garde ses
    /// données Riot et les champions joués (statut Accepte). Sinon le rapport est en revue (statut
    /// EnRevue) : la game reste en attente de la décision de l'organisateur. Rapport mal formé : 400 ;
    /// aucune game en attente, ou un autre rapport de la game déjà en revue : 409. Série terminée : un
    /// nouveau rapport est refusé (404, comme le code), mais le renvoi d'un rapport déjà reçu désigne
    /// encore sa game, sans rien modifier. Un rapport déjà reçu (même identifiant Riot) n'est jamais
    /// traité deux fois : son renvoi répond son statut (Accepte, EnRevue ou Rejete) sans rien créer.
    /// </summary>
    [HttpPost("companion/{code}/rapports")]
    [AccesParCodeCompanion(SerieTermineeAdmise = true)]
    [ProducesResponseType<RapportTraiteResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<RapportTraiteResponse>> Rapporter(string code, RapportDeGameRequest request)
    {
        var result = await _rapports.RecevoirAsync(this.SerieDuCodeCompanion().Id, request.ToRapport());
        if (!result.IsOk) return this.Refusal(result);

        return RapportTraiteResponse.From(result.Value!);
    }

    /// <summary>La timeline du client pèse environ 200 Ko pour 40 minutes : large marge, sans ouvrir la porte à tout.</summary>
    private const int TailleMaxDuReplay = 4 * 1024 * 1024;

    /// <summary>
    /// Sans connexion : le replay d'une partie, après son Rapport (ADR 0026). La Série du code doit avoir reçu
    /// ce Rapport, accepté ou en revue, sinon 404 ; elle peut être terminée. Partie d'une autre Série : 409.
    /// Sans timeline ou sans participants : 400. Un replay déjà reçu répond 204 sans rien modifier.
    /// </summary>
    [HttpPost("companion/{code}/replays")]
    [AccesParCodeCompanion(SerieTermineeAdmise = true)]
    [RequestSizeLimit(TailleMaxDuReplay)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status413PayloadTooLarge, "application/problem+json")]
    public async Task<IActionResult> EnvoyerLeReplay(string code, ReplayDeGameRequest request)
    {
        var result = await _replays.RecevoirAsync(this.SerieDuCodeCompanion().Id, request.RiotMatchId, request.ToReplay());
        return result.IsOk ? NoContent() : this.Refusal(result);
    }

    /// <summary>
    /// Sans connexion : le signal de présence du Companion, avec le PUUID du compte connecté au client
    /// LoL. Éphémère (gardé en mémoire) ; un PUUID inconnu de l'Instance ne fait pas échouer le signal.
    /// Code inconnu, renouvelé ou de Série terminée : 404, sans exception de renvoi.
    /// </summary>
    [HttpPost("companion/{code}/presence")]
    [AccesParCodeCompanion]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public IActionResult Signaler(string code, PresenceRequest request)
    {
        _presence.Signaler(request.Puuid, this.SerieDuCodeCompanion().Id);
        return NoContent();
    }

    /// <summary>
    /// Administrateurs : les Companions connectés (dernier signal de moins de 90 s), le plus récent
    /// d'abord, avec leur Joueur (null si le PUUID est inconnu), leur Série et « vu il y a X s ».
    /// </summary>
    [HttpGet("companion/connectes")]
    [Authorize(Policy = Policies.Admin)]
    [ProducesResponseType<List<CompanionConnecteResponse>>(StatusCodes.Status200OK)]
    public async Task<List<CompanionConnecteResponse>> Connectes()
    {
        var connectes = _presence.Connectes();
        var joueurs = (await _players.GetByPuuidsAsync(connectes.Select(c => c.Puuid).ToList()))
            .GroupBy(p => p.PUUID).ToDictionary(g => g.Key, g => g.First());
        return connectes.Select(c => CompanionConnecteResponse.From(c, joueurs.GetValueOrDefault(c.Puuid))).ToList();
    }
}

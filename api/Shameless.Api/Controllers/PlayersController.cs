using Shameless.Api.Auth;
using Shameless.Api.Models.Requests.Player;
using Shameless.Api.Models.Responses.Player;
using Shameless.Application.DTOs.Players;
using Shameless.Application.Discord;
using Shameless.Application.Interfaces;
using Shameless.Application.Joueurs;
using Shameless.Application.Picker;
using Shameless.Application.Riot;
using Shameless.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Shameless.Api.Controllers;

[ApiController]
[Route("players")]
public sealed class PlayersController : ControllerBase
{
    private readonly IPlayerService _playerService;
    private readonly CostCalculationService _costService;

    public PlayersController(IPlayerService playerService, CostCalculationService costService)
    {
        _playerService = playerService;
        _costService = costService;
    }

    [HttpGet]
    [Authorize(Policy = Policies.Lecture)]
    [ProducesResponseType<List<PlayerDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPlayers()
    {
        var players = await _playerService.GetPlayersAsync();
        return Ok(players);
    }

    [HttpGet("{playerId:int}")]
    [Authorize(Policy = Policies.Lecture)]
    [ProducesResponseType<PlayerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> GetPlayer(int playerId)
    {
        var player = await _playerService.GetPlayerAsync(playerId);
        return player == null ? JoueurIntrouvable() : Ok(player);
    }

    /// <summary>
    /// La fiche du Joueur : stats de customs sur ses games terminées, champions et rôles joués, notes de
    /// performance et historique, compte Discord lié, cost courant et rangs actuels, « Joué avec », résumé
    /// des 30 dernières games et liste des games. Les paramètres regroupent (<c>regroupement</c> : plat,
    /// soirée, jour) et filtrent (rôle, série, champion, résultat) la liste seulement.
    /// </summary>
    [HttpGet("{playerId:int}/fiche")]
    [Authorize(Policy = Policies.Lecture)]
    [ProducesResponseType<FicheJoueur>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> GetFiche(
        int playerId,
        [FromServices] FicheJoueurService fiches,
        [FromQuery] Regroupement regroupement = Regroupement.Plat,
        [FromQuery] Role? role = null,
        [FromQuery] int? serieId = null,
        [FromQuery] string? champion = null,
        [FromQuery] ResultatFiltre? resultat = null)
    {
        var fiche = await fiches.GetAsync(playerId, new FiltreDeGames(regroupement, role, serieId, champion, resultat));
        return fiche == null ? JoueurIntrouvable() : Ok(fiche);
    }

    /// <summary>Le compte Riot tel qu'il serait enregistré, sans créer de Joueur.</summary>
    [HttpGet("riot-preview")]
    [ProducesResponseType<RiotAccountPreview>(StatusCodes.Status200OK)]
    public async Task<IActionResult> PreviewRiotAccount([FromQuery] string riotId)
    {
        var preview = await _playerService.PreviewRiotAccountAsync(riotId);
        return preview == null
            ? Problem(statusCode: StatusCodes.Status404NotFound, detail: "Compte Riot introuvable. Vérifie le RiotId (Pseudo#TAG).")
            : Ok(preview);
    }

    [HttpPost]
    [ProducesResponseType<PlayerResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> CreatePlayer([FromBody] CreatePlayerRequest request)
    {
        var player = await _playerService.CreatePlayerAsync(request.Prenom, request.RiotId);
        return Ok(player);
    }

    [HttpGet("me")]
    [ProducesResponseType<PlayerDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyPlayer()
    {
        var player = await _playerService.GetPlayerByDiscordIdAsync(User.DiscordId());
        if (player == null) return NoLinkedPlayer();

        return Ok(player);
    }

    [HttpPost("link")]
    [ProducesResponseType<PlayerLinkResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> LinkPlayer([FromBody] LinkPlayerRequest request)
    {
        var result = await _playerService.LinkPlayerAsync(User.DiscordId(), request.PlayerId, User.Username(), User.AvatarUrl());

        return result switch
        {
            LinkResult.PlayerNotFound => JoueurIntrouvable(),
            LinkResult.AlreadyLinkedToAnotherPlayer => Problem(
                statusCode: StatusCodes.Status409Conflict,
                detail: "Ton compte Discord est déjà lié à un autre joueur. Délie-le d'abord."),
            _ => Ok(new PlayerLinkResponse(Success: true))
        };
    }

    /// <summary>
    /// Délie l'Utilisateur connecté de son Joueur : seule l'association disparaît. Le Joueur et ses stats,
    /// l'Utilisateur et son Compte Discord restent, et on peut se relier ensuite. Toujours pour soi-même.
    /// </summary>
    [HttpDelete("link")]
    [ProducesResponseType<PlayerLinkResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> UnlinkPlayer()
    {
        var unlinked = await _playerService.UnlinkPlayerAsync(User.DiscordId());
        return unlinked ? Ok(new PlayerLinkResponse(Success: true)) : NoLinkedPlayer();
    }

    /// <summary>
    /// Change le prénom et le Compte Riot d'un Joueur. Un autre compte est vérifié chez Riot, puis ses rangs et son
    /// rôle principal sont relus ; les games jouées et le cost restent au Joueur.
    /// </summary>
    [HttpPut("{playerId:int}")]
    [ProducesResponseType<PlayerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway, "application/problem+json")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> Modifier(int playerId, [FromBody] ModifierJoueurRequest request)
    {
        try
        {
            return await _playerService.ModifierAsync(playerId, request.Prenom, request.RiotId) switch
            {
                ModifierJoueurResult.PlayerNotFound => JoueurIntrouvable(),
                ModifierJoueurResult.CompteRiotIntrouvable => Problem(statusCode: StatusCodes.Status400BadRequest,
                    detail: "Compte Riot introuvable. Vérifie le Riot ID (Pseudo#TAG)."),
                ModifierJoueurResult.CompteRiotDejaPris => Problem(statusCode: StatusCodes.Status409Conflict,
                    detail: "Ce compte Riot est déjà celui d'un autre joueur."),
                _ => Ok(await _playerService.GetPlayerAsync(playerId)),
            };
        }
        catch (RiotException ex)
        {
            return Problem(statusCode: StatusCodes.Status502BadGateway, detail: $"Riot n'a pas pu vérifier ce compte, rien n'est modifié : {ex.Message}.");
        }
    }

    /// <summary>Lie un Utilisateur, qui s'est déjà connecté, à ce Joueur (ADR 0018).</summary>
    [HttpPut("{playerId:int}/discords/{discordId}")]
    [ProducesResponseType<PlayerLinkResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> LierUnDiscord(int playerId, string discordId)
    {
        if (DiscordId.Lire(discordId) is not { } id) return DiscordInvalide();
        return await _playerService.LinkUserToPlayerAsync(id.Valeur, playerId) switch
        {
            LinkResult.PlayerNotFound => JoueurIntrouvable(),
            LinkResult.UserNotFound => Problem(statusCode: StatusCodes.Status404NotFound,
                detail: "Cet utilisateur ne s'est jamais connecté à Shameless."),
            LinkResult.AlreadyLinkedToAnotherPlayer => Problem(statusCode: StatusCodes.Status409Conflict,
                detail: "Ce compte Discord est déjà lié à un autre joueur. Délie-le d'abord."),
            _ => Ok(new PlayerLinkResponse(Success: true)),
        };
    }

    /// <summary>Délie un Utilisateur de ce Joueur ; le Joueur, ses stats et ses autres liens restent (ADR 0018).</summary>
    [HttpDelete("{playerId:int}/discords/{discordId}")]
    [ProducesResponseType<PlayerLinkResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> DelierUnDiscord(int playerId, string discordId)
    {
        if (DiscordId.Lire(discordId) is not { } id) return DiscordInvalide();
        return await _playerService.UnlinkUserFromPlayerAsync(id.Valeur, playerId)
            ? Ok(new PlayerLinkResponse(Success: true))
            : Problem(statusCode: StatusCodes.Status404NotFound, detail: "Ce compte Discord n'est pas lié à ce joueur.");
    }

    /// <summary>Le cost du Joueur pour le mois en cours, avec le détail de son calcul (ADR 0012).</summary>
    [HttpGet("{playerId:int}/cost")]
    [Authorize(Policy = Policies.Lecture)]
    [ProducesResponseType<PlayerCostResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> GetPlayerCost(int playerId)
    {
        var cost = await _costService.CalculatePlayerCostPreview(playerId);
        return cost == null ? JoueurIntrouvable() : Ok(PlayerCostResponse.From(cost));
    }

    /// <summary>Le cost de chaque mois du Joueur conservé dans l'historique, du plus ancien au plus récent.</summary>
    [HttpGet("{playerId:int}/cost/historique")]
    [Authorize(Policy = Policies.Lecture)]
    [ProducesResponseType<PlayerCostHistoryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> GetPlayerCostHistory(int playerId)
    {
        var historique = await _costService.HistoriqueAsync(playerId);
        return historique == null
            ? JoueurIntrouvable()
            : Ok(new PlayerCostHistoryResponse(playerId, historique.Select(CostMensuelHistorique.From).ToList()));
    }

    /// <summary>
    /// Retire un Joueur : plus de fiche, plus de place dans le Picker ni les classements, Discord déliés. Ses games
    /// et ses stats restent ; ajouter de nouveau son Compte Riot le fait revenir. 409 s'il est dans une Série en cours.
    /// </summary>
    [HttpDelete("{playerId:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> Retirer(int playerId) =>
        await _playerService.RetirerAsync(playerId) switch
        {
            RetirerJoueurResult.Retire => NoContent(),
            RetirerJoueurResult.SerieEnCours => Problem(statusCode: StatusCodes.Status409Conflict,
                detail: "Ce joueur est dans une série en cours : termine-la, arrête-la ou remplace-le d'abord."),
            _ => JoueurIntrouvable(),
        };

    [HttpPut("{playerId:int}/cost")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> SetPlayerCost(int playerId, [FromBody] SetCostRequest request)
    {
        var cost = await _costService.FixerCostAsync(playerId, request.Cost);
        return cost == null ? JoueurIntrouvable() : Ok(new { playerId, cost });
    }

    [HttpPost("{playerId:int}/peak")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> SetPlayerPeak(int playerId, [FromBody] UpdatePeakRequest request)
    {
        var result = await _playerService.UpdatePeakForPlayerAsync(playerId, request.PeakTier, request.PeakDivision, request.PeakSeason, request.PeakLp);
        return result switch
        {
            PeakResult.Updated => Ok(new { ok = true }),
            PeakResult.InvalidSeason => SaisonInvalide(),
            _ => JoueurIntrouvable(),
        };
    }

    [HttpDelete("{playerId:int}/peak")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<IActionResult> DeletePlayerPeak(int playerId)
    {
        var result = await _playerService.UpdatePeakForPlayerAsync(playerId, null, null, null, 0);
        return result == PeakResult.Updated ? Ok(new { ok = true }) : JoueurIntrouvable();
    }

    /// <summary>Les saisons qu'on peut choisir pour un peak, de S24 à la saison courante.</summary>
    [HttpGet("peak/saisons")]
    [ProducesResponseType<PeakSaisonsResponse>(StatusCodes.Status200OK)]
    public IActionResult GetPeakSaisons([FromServices] TimeProvider clock)
    {
        var annee = clock.GetUtcNow().Year;
        return Ok(new PeakSaisonsResponse(SaisonsDePeak.Jusqua(annee), SaisonsDePeak.Courante(annee)));
    }

    [HttpPost("peak")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<IActionResult> UpdatePeak([FromBody] UpdatePeakRequest request)
    {
        var result = await _playerService.UpdatePeakAsync(User.DiscordId(), request.PeakTier, request.PeakDivision, request.PeakSeason, request.PeakLp);
        return result switch
        {
            PeakResult.Updated => Ok(new { ok = true }),
            PeakResult.InvalidSeason => SaisonInvalide(),
            _ => NoLinkedPlayer(),
        };
    }

    [HttpDelete("peak")]
    public async Task<IActionResult> DeletePeak()
    {
        var result = await _playerService.UpdatePeakAsync(User.DiscordId(), null, null, null, 0);
        return result == PeakResult.Updated ? Ok(new { ok = true }) : NoLinkedPlayer();
    }

    private ObjectResult SaisonInvalide() =>
        Problem(statusCode: StatusCodes.Status400BadRequest, detail: "La saison du peak doit aller de S24 à la saison courante.");

    private ObjectResult DiscordInvalide() =>
        Problem(statusCode: StatusCodes.Status400BadRequest, detail: "discordId est un identifiant Discord (snowflake, en texte).");

    /// <summary>La réponse unique à un Joueur inconnu.</summary>
    private ObjectResult JoueurIntrouvable() =>
        Problem(statusCode: StatusCodes.Status404NotFound, detail: "Ce joueur n'existe pas ou a été retiré.");

    private ObjectResult NoLinkedPlayer() =>
        Problem(statusCode: StatusCodes.Status404NotFound, detail: "Aucun joueur n'est lié à ton compte Discord.");
}
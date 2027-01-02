using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Extensions;
using Shameless.Api.Models.Requests.Picker;
using Shameless.Api.Models.Responses.Picker;
using Shameless.Api.Models.Responses.Series;
using Shameless.Application.Services;

namespace Shameless.Api.Controllers;

/// <summary>Le Picker de la Soirée ouverte. Son état est restitué avec la Soirée ouverte.</summary>
[ApiController]
[Route("soirees/open/picker")]
public sealed class PickerController : ControllerBase
{
    private readonly PickerService _pickerService;

    public PickerController(PickerService pickerService) => _pickerService = pickerService;

    /// <summary>
    /// Les Joueurs liés présents en vocal Discord, à ajouter au Picker. L'API les demande au bot avec
    /// sa propre clé : le navigateur ne la voit jamais. Bot non configuré ou indisponible : 503.
    /// </summary>
    [HttpGet("candidats-vocaux")]
    [ProducesResponseType<CandidatsVocaux>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<CandidatsVocaux>> GetCandidatsVocaux(
        [FromServices] CandidatsVocauxService candidats, CancellationToken cancellationToken) =>
        await candidats.GetAsync(cancellationToken);

    /// <summary>Coche les dix joueurs : ouvre la session de Picker, ou remplace sa sélection.</summary>
    [HttpPut("selection")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> Select([FromBody] SelectPlayersRequest request)
    {
        var result = await _pickerService.SelectAsync(request.PlayerIds ?? []);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>Tire les Équipes par Roulette, Aléatoire ou Équilibrée. Tirer à nouveau relance.</summary>
    [HttpPost("roulette")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> TirerRoulette([FromBody] TirerRouletteRequest request)
    {
        var result = await _pickerService.TirerRouletteAsync(request.Variante);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>
    /// Retouche les Équipes tirées à la Roulette : échange deux joueurs d'Équipes différentes, ou remplace un des
    /// dix par un joueur de l'extérieur. Le nouveau venu prend la place et le rôle du sortant.
    /// </summary>
    [HttpPost("roulette/remplacement")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> Remplacer([FromBody] RemplacerJoueurRequest request)
    {
        var result = await _pickerService.RemplacerAsync(request.SortantId, request.EntrantId);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>Lance une Draft : capitaines et premier pick. La lancer à nouveau la recommence.</summary>
    [HttpPost("draft")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> LancerDraft([FromBody] LancerDraftRequest request)
    {
        var result = await _pickerService.LancerDraftAsync(
            request.Capitaines, request.CapitaineA, request.CapitaineB, request.PremierPick);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>Un pick de la Draft, par le capitaine de l'Équipe au trait.</summary>
    [HttpPost("draft/picks")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> Pick([FromBody] PickRequest request)
    {
        var result = await _pickerService.PickAsync(request.Equipe, request.PlayerId);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>
    /// Attribue un rôle à chaque joueur des deux Équipes formées, Hors rôle ou Aléatoire, sans
    /// changer les Équipes. Lancer à nouveau relance.
    /// </summary>
    [HttpPost("autorole")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> Autorole([FromBody] AutoroleRequest request)
    {
        var result = await _pickerService.AutoroleAsync(request.Variante);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>Efface les rôles attribués : ils se choisissent en jeu. Les Équipes ne changent pas.</summary>
    [HttpDelete("autorole")]
    [ProducesResponseType<PickerResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PickerResponse>> EffacerLesRoles()
    {
        var result = await _pickerService.AutoroleAsync(null);
        if (!result.IsOk) return this.Refusal(result);
        return PickerResponse.From(result.Value!);
    }

    /// <summary>Valide le tirage : crée la Série entre les deux Équipes et clôt la session de Picker.</summary>
    [HttpPost("validate")]
    [ProducesResponseType<CreateSeriesResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<CreateSeriesResponse>> Validate([FromBody] ValidatePickerRequest request)
    {
        var result = await _pickerService.ValidateAsync(
            request.Format, request.Fearless, request.CapitaineA, request.CapitaineB, request.ModeDeDraft);
        if (!result.IsOk) return this.Refusal(result);

        var id = result.Value!.Id;
        return Created($"/series/{id}", new CreateSeriesResponse(id));
    }
}

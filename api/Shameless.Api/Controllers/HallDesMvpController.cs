using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shameless.Api.Auth;
using Shameless.Application.Services;
using Shameless.Application.Stats;

namespace Shameless.Api.Controllers;

/// <summary>Le Hall des MVP : le cumul historique des MVP, sans remise à zéro mensuelle.</summary>
[ApiController]
[Route("hall-des-mvp")]
public sealed class HallDesMvpController : ControllerBase
{
    private readonly ClassementsService _classements;

    public HallDesMvpController(ClassementsService classements) => _classements = classements;

    /// <summary>
    /// Les Joueurs au moins une fois MVP (meilleure note de l'Équipe gagnante), du plus au moins titré ; les ex æquo
    /// partagent le même rang (1, 1, 3). Une game sans stats n'a pas de MVP.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = Policies.Lecture)]
    [ProducesResponseType<HallDesMvp>(StatusCodes.Status200OK)]
    public async Task<ActionResult<HallDesMvp>> Get() => await _classements.GetHallDesMvpAsync();
}

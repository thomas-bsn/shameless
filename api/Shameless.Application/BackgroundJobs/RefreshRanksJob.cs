using Shameless.Application.Interfaces;
using Shameless.Application.Riot;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Shameless.Application.BackgroundJobs;

/// <summary>
/// L'actualisation automatique des joueurs. La clé Riot, l'interrupteur et l'intervalle peuvent changer à tout
/// moment (ADR 0025) : le job regarde chaque minute s'il est l'heure.
/// </summary>
public class RefreshRanksJob : BackgroundService
{
    private static readonly TimeSpan Verification = TimeSpan.FromMinutes(1);

    private readonly IServiceProvider _services;
    private readonly ILogger<RefreshRanksJob> _logger;
    private readonly RefreshRanksJobOptions _options;
    private readonly TimeProvider _clock;
    private DateTimeOffset? _dernierPassage;

    public RefreshRanksJob(IServiceProvider services, ILogger<RefreshRanksJob> logger, IOptions<RefreshRanksJobOptions> options, TimeProvider clock)
    {
        _services = services;
        _logger = logger;
        _options = options.Value;
        _clock = clock;
    }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (!_services.GetRequiredService<ActualisationRiot>().Disponible)
            _logger.LogWarning("No Riot API key configured: rank refresh disabled until one is set in Admin > Réglages");

        while (!ct.IsCancellationRequested)
        {
            await PasserAsync();
            await Task.Delay(Verification, _clock, ct);
        }
    }

    /// <summary>Un passage du job : actualise les joueurs si l'intervalle est écoulé.</summary>
    public async Task PasserAsync()
    {
        // Même verrou que les actualisations de l'Administration : un seul lancement à la fois.
        var coordinateur = _services.GetRequiredService<ActualisationRiot>();
        var maintenant = _clock.GetUtcNow();
        if (!_options.Active || !coordinateur.Disponible || maintenant < _dernierPassage + _options.Intervalle) return;

        // Les rôles : le lundi, ou au premier passage d'une nouvelle semaine si l'intervalle saute le lundi.
        var relireLesRoles = _dernierPassage is { } dernier ? Lundi(dernier) != Lundi(maintenant) : maintenant.DayOfWeek == DayOfWeek.Monday;
        _dernierPassage = maintenant;
        try
        {
            var execute = await coordinateur.ExecuterSiLibreAsync("Actualisation automatique", async () =>
            {
                using var scope = _services.CreateScope();
                var playerService = scope.ServiceProvider.GetRequiredService<IPlayerService>();

                _logger.LogInformation("Starting automatic rank refresh");

                await playerService.RefreshAllRanksAsync();
                await playerService.RefreshRiotIdsAsync();

                if (relireLesRoles)
                {
                    _logger.LogInformation("Starting weekly main role refresh");
                    await playerService.RefreshAllMainRolesAsync();
                }

                _logger.LogInformation("Refresh completed successfully");
            });
            if (!execute) _logger.LogInformation("Automatic refresh skipped: an Administrator refresh is already running");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "RefreshRanksJob failed");
        }
    }

    private static DateTime Lundi(DateTimeOffset jour) => jour.UtcDateTime.Date.AddDays(-(((int)jour.DayOfWeek + 6) % 7));
}

using Shameless.Application.Services;

namespace Shameless.Api.Startup;

/// <summary>Au démarrage, ce qui a été réglé dans l'Administration remplace les variables : la liaison du bot (ADR 0024) et les réglages (ADR 0025).</summary>
public sealed class ChargementDesReglages(IServiceScopeFactory scopes) : IHostedService
{
    public async Task StartAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<LiaisonBotService>().ChargerAsync();
        await scope.ServiceProvider.GetRequiredService<ReglagesInstanceService>().ChargerAsync();
    }

    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
}

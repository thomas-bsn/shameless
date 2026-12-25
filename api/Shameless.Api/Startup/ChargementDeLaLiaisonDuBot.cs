using Shameless.Application.Services;

namespace Shameless.Api.Startup;

/// <summary>Au démarrage, la liaison faite depuis Admin > Bot remplace les variables du bot (ADR 0024).</summary>
public sealed class ChargementDeLaLiaisonDuBot(IServiceScopeFactory scopes) : IHostedService
{
    public async Task StartAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<LiaisonBotService>().ChargerAsync();
    }

    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
}

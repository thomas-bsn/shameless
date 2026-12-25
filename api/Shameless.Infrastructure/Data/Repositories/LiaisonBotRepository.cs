using Microsoft.EntityFrameworkCore;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Infrastructure.Data.Repositories;

public sealed class LiaisonBotRepository(AppDbContext db) : ILiaisonBotRepository
{
    public Task<LiaisonBot> GetAsync() => db.LiaisonBot.AsNoTracking().SingleAsync();

    public Task EnregistrerCodeAsync(string empreinte, DateTime expireLe) =>
        db.LiaisonBot.ExecuteUpdateAsync(s => s
            .SetProperty(l => l.CodeEmpreinte, empreinte)
            .SetProperty(l => l.CodeExpireLe, expireLe));

    public async Task<bool> TryLierAsync(string empreinte, DateTime maintenant, string botUrl, string secrets) =>
        await db.LiaisonBot
            .Where(l => l.CodeEmpreinte == empreinte && l.CodeExpireLe > maintenant)
            .ExecuteUpdateAsync(s => s
                .SetProperty(l => l.CodeEmpreinte, (string?)null)
                .SetProperty(l => l.CodeExpireLe, (DateTime?)null)
                .SetProperty(l => l.BotUrl, botUrl)
                .SetProperty(l => l.Secrets, secrets)
                .SetProperty(l => l.LieeLe, maintenant)) == 1;

    public Task DelierAsync() =>
        db.LiaisonBot.ExecuteUpdateAsync(s => s
            .SetProperty(l => l.CodeEmpreinte, (string?)null)
            .SetProperty(l => l.CodeExpireLe, (DateTime?)null)
            .SetProperty(l => l.BotUrl, (string?)null)
            .SetProperty(l => l.Secrets, (string?)null)
            .SetProperty(l => l.LieeLe, (DateTime?)null));
}

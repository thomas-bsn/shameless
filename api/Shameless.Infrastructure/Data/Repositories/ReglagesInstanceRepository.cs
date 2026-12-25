using Microsoft.EntityFrameworkCore;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Infrastructure.Data.Repositories;

public sealed class ReglagesInstanceRepository(AppDbContext db) : IReglagesInstanceRepository
{
    public Task<ReglagesInstance> GetAsync() => db.ReglagesInstance.AsNoTracking().SingleAsync();

    public async Task ModifierAsync(Action<ReglagesInstance> modifier)
    {
        modifier(await db.ReglagesInstance.SingleAsync());
        await db.SaveChangesAsync();
    }
}

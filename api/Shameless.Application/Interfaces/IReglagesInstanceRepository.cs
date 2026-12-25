using Shameless.Application.Entities;

namespace Shameless.Application.Interfaces;

public interface IReglagesInstanceRepository
{
    Task<ReglagesInstance> GetAsync();

    Task ModifierAsync(Action<ReglagesInstance> modifier);
}

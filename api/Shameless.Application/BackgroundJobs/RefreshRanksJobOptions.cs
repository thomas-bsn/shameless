namespace Shameless.Application.BackgroundJobs;

/// <summary>L'actualisation automatique des joueurs, réglée dans Admin > Réglages (ADR 0025). Sans clé Riot, elle ne fait rien.</summary>
public sealed class RefreshRanksJobOptions
{
    public bool Active { get; set; } = true;

    public TimeSpan Intervalle { get; set; } = TimeSpan.FromHours(24);
}

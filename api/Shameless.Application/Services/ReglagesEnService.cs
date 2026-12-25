using Microsoft.Extensions.Options;
using Shameless.Application.BackgroundJobs;
using Shameless.Application.Clips;
using Shameless.Application.Entities;
using Shameless.Application.Riot;
using Shameless.Application.Votes;

namespace Shameless.Application.Services;

/// <summary>
/// Change les réglages de l'Instance à chaud, comme <see cref="Bot.ReglagesDuBot"/> : les options sont des objets
/// uniques, partagés par tous leurs lecteurs. Les valeurs du démarrage sont gardées comme replis.
/// </summary>
public sealed class ReglagesEnService(
    IOptions<RiotApiOptions> riot,
    IOptions<RefreshRanksJobOptions> actualisation,
    IOptions<FermetureAutomatiqueSoireeOptions> soiree,
    IOptions<VotesOptions> votes,
    IOptions<ClipsOptions> clips,
    IOptions<InstanceOptions> instance)
{
    private const int Mo = 1024 * 1024;

    private readonly long _octetsParDefaut = clips.Value.MaxFileSizeBytes;
    private readonly TimeSpan _fermetureParDefaut = soiree.Value.AutoCloseAfter;

    /// <summary>Tenu pendant « écrire en base puis appliquer » : deux changements simultanés ne se croisent pas.</summary>
    public SemaphoreSlim Verrou { get; } = new(1, 1);

    /// <summary>La clé donnée par la variable d'environnement ; null sans variable.</summary>
    public string? CleDeLaVariable { get; } = string.IsNullOrWhiteSpace(riot.Value.ApiKey) ? null : riot.Value.ApiKey;

    public string? Cle => string.IsNullOrWhiteSpace(riot.Value.ApiKey) ? null : riot.Value.ApiKey;

    /// <summary>Les replis, dans les unités de l'écran.</summary>
    public (bool Active, int Heures, int FermetureMinutes, int VoteMinutes, int ClipMo, string Fuseau, bool SitePublic, bool FondEnClips, bool ThemeNoel) Replis { get; } = (
        actualisation.Value.Active,
        (int)actualisation.Value.Intervalle.TotalHours,
        (int)soiree.Value.AutoCloseAfter.TotalMinutes,
        (int)votes.Value.Duree.TotalMinutes,
        (int)(clips.Value.MaxFileSizeBytes / Mo),
        instance.Value.TimeZone,
        instance.Value.SitePublic,
        instance.Value.FondEnClips,
        instance.Value.ThemeNoel);

    public void Appliquer(ReglagesInstance reglages, string? cle)
    {
        riot.Value.ApiKey = cle;
        actualisation.Value.Active = reglages.ActualisationActive ?? Replis.Active;
        actualisation.Value.Intervalle = TimeSpan.FromHours(reglages.ActualisationHeures ?? Replis.Heures);
        soiree.Value.AutoCloseAfter = reglages.FermetureSoireeMinutes is { } minutes ? TimeSpan.FromMinutes(minutes) : _fermetureParDefaut;
        votes.Value.Duree = TimeSpan.FromMinutes(reglages.DureeDuVoteMinutes ?? Replis.VoteMinutes);
        clips.Value.MaxFileSizeBytes = reglages.TailleMaxClipMo is { } mo ? (long)mo * Mo : _octetsParDefaut;
        instance.Value.TimeZone = reglages.FuseauHoraire ?? Replis.Fuseau;
        instance.Value.SitePublic = reglages.SitePublic ?? Replis.SitePublic;
        instance.Value.FondEnClips = reglages.FondEnClips ?? Replis.FondEnClips;
        instance.Value.ThemeNoel = reglages.ThemeNoel ?? Replis.ThemeNoel;
    }
}

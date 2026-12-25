namespace Shameless.Application.Votes;

/// <summary>Le vote du DOFD, réglé dans Admin > Réglages (ADR 0025).</summary>
public sealed class VotesOptions
{
    /// <summary>Lue à la fin d'une Game, qui garde alors sa propre heure de fermeture.</summary>
    public TimeSpan Duree { get; set; } = TimeSpan.FromMinutes(10);
}

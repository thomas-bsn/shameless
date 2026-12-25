namespace Shameless.Application;

/// <summary>
/// Le jour auquel le calendrier range une soirée, qui peut passer minuit : il va de 6 h à 6 h le lendemain,
/// heure de l'Instance. Le site applique la même coupure (<c>jourDeSoiree</c>, web/src/lib/history.ts).
/// </summary>
public static class JourDeSoiree
{
    /// <summary>L'instant UTC où commence la soirée de ce jour ; elle finit quand commence celle du lendemain.</summary>
    public static DateTime Debut(DateOnly jour, TimeZoneInfo fuseau) =>
        TimeZoneInfo.ConvertTimeToUtc(jour.ToDateTime(new TimeOnly(6, 0)), fuseau);
}

using Shameless.Application.Entities;

namespace Shameless.Application.Stats;

/// <summary>Le Hall des MVP : le cumul historique des badges MVP (<see cref="BadgeDeGame.MeilleurePerf"/>).</summary>
public sealed record HallDesMvp(List<LigneHallDesMvp> Joueurs)
{
    /// <summary>Le nombre de MVP de chaque Joueur qui en a au moins un. Une game sans note n'a pas de MVP.</summary>
    public static Dictionary<int, int> Compter(IEnumerable<CustomGame> games) =>
        games
            .SelectMany(g => LectureDeLaGame.Calculer(g).Where(l => l.Value.Badge == BadgeDeGame.MeilleurePerf))
            .CountBy(l => l.Key)
            .ToDictionary();

    /// <summary>Du plus au moins titré (puis par prénom) ; les ex æquo partagent le même rang (1, 1, 3).</summary>
    public static HallDesMvp Classer(IEnumerable<Player> joueurs, IReadOnlyDictionary<int, int> mvps) => new(
        joueurs
            .Select(j => new LigneHallDesMvp(1 + mvps.Values.Count(n => n > mvps[j.Id]), j.Id, j.Prenom, mvps[j.Id]))
            .OrderBy(l => l.Rang)
            .ThenBy(l => l.Prenom, StringComparer.OrdinalIgnoreCase)
            .ToList());
}

/// <summary>La ligne d'un Joueur au Hall des MVP.</summary>
/// <param name="Rang">Partagé par les ex æquo (1, 1, 3).</param>
/// <param name="Mvp">Le nombre de games dont il est le MVP.</param>
public sealed record LigneHallDesMvp(int Rang, int PlayerId, string Prenom, int Mvp);

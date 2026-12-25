using Shameless.Application.Entities;
using Shameless.Application.Stats;

namespace Shameless.Application.Joueurs;

/// <summary>Les champions en custom qui représentent chaque Joueur.</summary>
public static class MeilleursChampions
{
    private const int Nombre = 3;
    /// <summary>En dessous, une note moyenne ne dit rien : le champion ne compte que par ses games jouées.</summary>
    private const int GamesNoteesMin = 3;

    /// <summary>
    /// Trois champions au plus par Joueur, à partir de Games terminées : d'abord les meilleures notes moyennes,
    /// puis les plus joués. Un Joueur sans champion connu est absent.
    /// </summary>
    public static Dictionary<int, List<string>> ParJoueur(IEnumerable<CustomGame> games) =>
        games
            .SelectMany(g =>
            {
                var notes = NotesDeLaGame.Calculer(g);
                return g.Participants.Select(p => (p.PlayerId, Champion: ValeursEffectives.Champion(p), notes[p.PlayerId]?.Note));
            })
            .Where(p => p.Champion is not null)
            .GroupBy(p => p.PlayerId)
            .ToDictionary(joueur => joueur.Key, joueur => joueur
                .GroupBy(p => p.Champion!)
                .Select(c => (Champion: c.Key, Games: c.Count(), Moyenne: c.Count(p => p.Note is not null) >= GamesNoteesMin ? c.Average(p => p.Note) : null))
                .OrderByDescending(c => c.Moyenne ?? -1)
                .ThenByDescending(c => c.Games)
                .ThenBy(c => c.Champion, StringComparer.Ordinal)
                .Take(Nombre)
                .Select(c => c.Champion)
                .ToList());
}

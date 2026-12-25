namespace Shameless.Application.Entities;

/// <summary>
/// Le Replay d'une partie, tel que le Companion l'a envoyé (ADR 0026). Il se lit par l'identifiant Riot de
/// la game, jamais par sa seule game : un Rapport en revue puis rejeté ne lui laisse pas un mauvais replay.
/// Aucune navigation n'y mène depuis <see cref="CustomGame"/> : une liste de games ne le charge pas.
/// </summary>
public class ReplayDeGame
{
    public int Id { get; set; }

    /// <summary>La game du Rapport de cette partie ; le replay disparaît avec elle.</summary>
    public int GameId { get; set; }
    public string RiotMatchId { get; set; } = string.Empty;

    /// <summary>Le JSON reçu, gardé brut : une meilleure conversion profitera aux replays déjà reçus.</summary>
    public string Contenu { get; set; } = "{}";
    public DateTime RecuLe { get; set; }
}

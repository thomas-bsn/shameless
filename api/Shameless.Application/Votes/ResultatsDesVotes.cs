using Shameless.Application.Entities;

namespace Shameless.Application.Votes;

/// <summary>
/// La fenêtre des votes d'une Game : ouverte à sa fin (<c>CompletedAt</c>), close à l'heure
/// fixée à ce moment-là (<c>VotesFermentLe</c>, d'après <see cref="VotesOptions.Duree"/>).
/// </summary>
public static class FenetreDeVote
{
    // La durée d'avant l'ADR 0025, pour une Game terminée par une ancienne API : elle n'a pas noté d'heure de fermeture.
    private static readonly TimeSpan DureeSansHeureNotee = TimeSpan.FromMinutes(10);

    public const string AVenir = "a_venir";
    public const string Ouverts = "ouverts";
    public const string Clos = "clos";

    /// <summary>L'heure de fermeture des votes, null tant que la Game n'est pas terminée.</summary>
    public static DateTime? Fermeture(CustomGame game) => game.VotesFermentLe ?? game.CompletedAt + DureeSansHeureNotee;

    /// <summary>« a_venir » tant que la Game n'est pas terminée, « ouverts » jusqu'à la fermeture, puis « clos ».</summary>
    public static string Statut(CustomGame game, DateTime maintenant) =>
        game.Status != GameStatuses.Completed || Fermeture(game) is not { } fermeture ? AVenir
        : maintenant < fermeture ? Ouverts
        : Clos;
}

/// <summary>
/// Les résultats des votes DOFD d'une Game.
/// </summary>
/// <param name="Statut">« a_venir » (Game en cours), « ouverts » ou « clos » (voir <see cref="FenetreDeVote"/>).</param>
/// <param name="OuvertureLe">La fin de la Game, null tant qu'elle n'est pas terminée.</param>
/// <param name="FermetureLe">La fermeture des votes, null tant qu'elle n'est pas terminée.</param>
/// <param name="Votants">Le nombre de votants ayant choisi au moins un Joueur.</param>
/// <param name="Bulletins">
/// Qui a voté pour qui, une fois les votes clos (vide avant) : les bulletins nominatifs, par nom du votant (ADR 0029).
/// </param>
/// <param name="Anonymes">Le nombre de bulletins d'avant l'ADR 0029, sans nom ; renseigné avec <paramref name="Bulletins"/> seulement.</param>
public sealed record ResultatsDesVotes(
    int GameId,
    string Statut,
    DateTime? OuvertureLe,
    DateTime? FermetureLe,
    int Votants,
    ResultatDuTitre Dofd,
    List<BulletinNominatif> Bulletins,
    int Anonymes)
{
    /// <summary>
    /// Les résultats d'une Game chargée avec ses participants et leurs Joueurs, d'après ses bulletins.
    /// </summary>
    public static ResultatsDesVotes Calculer(CustomGame game, IEnumerable<BulletinDeVote> bulletins, DateTime maintenant)
    {
        var liste = bulletins.ToList();
        var statut = FenetreDeVote.Statut(game, maintenant);
        var clos = statut == FenetreDeVote.Clos;
        var joueurs = game.Participants.ToDictionary(p => p.PlayerId, p => p.Player);
        var exprimes = clos ? liste.Where(b => b.DofdPlayerId is not null).ToList() : [];
        return new ResultatsDesVotes(
            game.Id,
            statut,
            game.CompletedAt,
            FenetreDeVote.Fermeture(game),
            liste.Count(b => b.DofdPlayerId is not null),
            ResultatDuTitre.Calculer(game, liste.Select(b => b.DofdPlayerId), clos),
            exprimes
                .Where(b => b.VotantNom is not null)
                .Select(b => new BulletinNominatif(b.VotantNom!, b.DofdPlayerId!.Value, joueurs.GetValueOrDefault(b.DofdPlayerId.Value)?.Prenom ?? "", b.VotantAvatarUrl))
                .OrderBy(b => b.VotantNom, StringComparer.OrdinalIgnoreCase)
                .ToList(),
            exprimes.Count(b => b.VotantNom is null));
    }
}

/// <summary>Un bulletin nominatif : le votant (et sa photo Discord, si le bot l'a donnée) et le Joueur qu'il a désigné DOFD.</summary>
public sealed record BulletinNominatif(string VotantNom, int DofdPlayerId, string DofdPrenom, string? VotantAvatarUrl = null);

/// <summary>Le résultat du titre de DOFD.</summary>
/// <param name="Gagnants">
/// Les Joueurs ayant reçu le plus de voix, tous reconnus en cas d'égalité ; vide tant que les votes
/// ne sont pas clos ou si personne n'a voté pour ce titre.
/// </param>
/// <param name="Decompte">
/// Les voix reçues par chaque Joueur qui en a, de la plus à la moins votée ; vide tant que les votes
/// ne sont pas clos, pour ne pas influencer les votants.
/// </param>
public sealed record ResultatDuTitre(List<int> Gagnants, List<VoixDuJoueur> Decompte)
{
    public static ResultatDuTitre Calculer(CustomGame game, IEnumerable<int?> choix, bool clos)
    {
        if (!clos) return new ResultatDuTitre([], []);
        var joueurs = game.Participants.ToDictionary(p => p.PlayerId, p => p.Player);
        var decompte = choix
            .OfType<int>()
            .GroupBy(playerId => playerId)
            .Select(g => new VoixDuJoueur(g.Key, joueurs.GetValueOrDefault(g.Key)?.Prenom ?? "", g.Count(), joueurs.GetValueOrDefault(g.Key)?.AvatarUrl))
            .OrderByDescending(v => v.Voix)
            .ThenBy(v => v.Prenom, StringComparer.OrdinalIgnoreCase)
            .ToList();
        var max = decompte.Count == 0 ? 0 : decompte[0].Voix;
        var gagnants = decompte.Where(v => v.Voix == max).Select(v => v.PlayerId).ToList();
        return new ResultatDuTitre(gagnants, decompte);
    }
}

/// <summary>Les voix reçues par un Joueur pour un titre.</summary>
public sealed record VoixDuJoueur(int PlayerId, string Prenom, int Voix, string? AvatarUrl = null);

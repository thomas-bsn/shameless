using Shameless.Companion.Core;

namespace Shameless.Companion.App;

/// <summary>
/// Le branchement de l'envoi des Rapports dans l'app (#162) : stockage dans les dossiers de l'app, envoi dès
/// <see cref="SurveillanceFinDeGame.RapportConstruit"/>, renvoi de la file au lancement.
/// <para>Dossier de données (file, pseudos en cache, journal) : <c>LocalApplicationData/Shameless Companion</c>.
/// Fichiers de Rapport : <c>Documents/Shameless Companion/Rapports/rapport-&lt;riotMatchId&gt;.json</c>, un dossier
/// que le joueur retrouve sans effort pour remettre le fichier à la main (<c>Rapports</c> du dossier de données si Windows interdit Documents).</para>
/// </summary>
internal static class BrancheEnvoi
{
    private static readonly string Donnees = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Shameless Companion");
    private static readonly string Rapports = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Shameless Companion", "Rapports");

    /// <summary>Où chercher les Fichiers de Rapport : le dossier habituel, puis celui de repli de <see cref="StockageEnvoiDisque"/>.</summary>
    public static IReadOnlyList<string> DossiersDesRapports { get; } = [Rapports, Path.Combine(Donnees, "Rapports")];

    public static EnvoiViewModel Brancher(
        IClientLol client, SurveillanceFinDeGame surveillance, ConnexionCompanion connexion, Action reverifierCode, IStockageIdentifiants identifiants, CompteDiscord compte, HttpClient http, IJournal journal, CancellationToken arret)
    {
        var envoi = new EnvoiRapports(new StockageEnvoiDisque(Donnees, Rapports), identifiants, http, journal);
        // Replay (ADR 0026) : lu dès la fin de la game, envoyé en arrière-plan une fois le Rapport reçu.
        var replays = new EnvoiReplays(client, http, journal);
        surveillance.RapportConstruit += rapport =>
        {
            // Une custom jouée hors de Shameless : sans cela, elle attendrait en file et partirait vers la Série suivante.
            if (compte.SansSerie && identifiants.Lire() is null)
            {
                journal.Ecrire($"Rapport {rapport.RiotMatchId} ignoré : aucune série en cours sur le site.");
                return;
            }
            _ = envoi.SoumettreAsync(rapport, arret);
            replays.Preparer(rapport.RiotMatchId, arret);
        };
        envoi.RapportRecu += (riotMatchId, ids) => _ = replays.EnvoyerAsync(riotMatchId, ids, arret);
        envoi.CodeRefuse += reverifierCode;
        connexion.SerieReconnue += () => _ = envoi.DemarrerAsync(arret);
        _ = envoi.DemarrerAsync(arret);
        return new EnvoiViewModel(envoi, arret, OuvreurFichier.Reveler);
    }
}

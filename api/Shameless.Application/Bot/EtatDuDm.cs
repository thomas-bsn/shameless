using Shameless.Application.Entities;

namespace Shameless.Application.Bot;

/// <summary>
/// Où en est le DM du Lien capitaine d'une Équipe, pour l'organisateur (ADR 0017) : <c>Etat</c> est une valeur
/// du contrat, <c>Capitaine</c> le prénom du Capitaine actuel. « envoye » vaut pour le lien et le Capitaine
/// actuels ; tout ce qui n'est ni « en_cours » ni « envoye » est à envoyer à la main.
/// </summary>
public sealed record EtatDuDm(string Etat, string? Capitaine)
{
    /// <summary>À partir de combien d'échecs le bot est dit injoignable (une quinzaine de secondes) ; il est retenté ensuite.</summary>
    private const int EchecsAvantInjoignable = 3;

    /// <summary>Demande la composition (comptes Discord liés) et les liens de la Série chargés.</summary>
    public static EtatDuDm De(BestOfSeries series, string equipe, EvenementBot? evenement, bool webhooksActifs)
    {
        if (series.PlayersOf(equipe).SingleOrDefault(p => p.Capitaine) is not { } capitaine)
            return new EtatDuDm("sans_capitaine", null);

        var lien = series.LienCapitaine(equipe);
        var aLivrer = evenement?.Statut == StatutEvenementBot.ALivrer;
        var tente = lien.DmPlayerId != null;
        var memeCapitaine = lien.DmPlayerId == capitaine.PlayerId;
        var memeEnvoi = memeCapitaine && lien.DmSecret == lien.Secret;

        string etat;
        if (memeEnvoi && lien.DmEnvoyeLe != null) etat = "envoye";
        else if (lien.EchecDmRaison is { } raison && lien.EchecDmPlayerId == capitaine.PlayerId) etat = raison;
        else if (evenement == null || (aLivrer && !webhooksActifs)) etat = "aucun_bot";
        // Pas encore livré, l'événement part encore vers un nouveau Capitaine ; le même n'est pas recontacté par le bot.
        else if (tente && !memeEnvoi && (!aLivrer || memeCapitaine)) etat = "lien_renouvele";
        else if (GameDuBot.DiscordIdDe(capitaine.Player) == null) etat = "compte_non_lie";
        else if (tente && (evenement.Statut == StatutEvenementBot.Abandonne || evenement.Tentatives >= EchecsAvantInjoignable && aLivrer))
            etat = "bot_injoignable";
        // Livré sans compte rendu : un bot trop ancien pour envoyer les liens accepte l'événement et l'ignore.
        else etat = aLivrer ? "en_cours" : "autre";

        return new EtatDuDm(etat, capitaine.Player.Prenom);
    }
}

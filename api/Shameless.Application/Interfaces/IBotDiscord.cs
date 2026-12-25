namespace Shameless.Application.Interfaces;

/// <summary>Les membres humains du salon vocal le plus peuplé du serveur, vus par le bot.</summary>
/// <param name="ChannelId">Le salon retenu, null si personne n'est en vocal.</param>
/// <param name="MemberIds">Les IDs Discord des membres présents, triés.</param>
public sealed record CandidatsVocauxDuBot(string? ChannelId, IReadOnlyList<long> MemberIds);

/// <summary>Un webhook à livrer au bot : l'enveloppe v1 du contrat, hors signature.</summary>
/// <param name="EventId">Identifiant stable : le même pour chaque tentative, le bot dédoublonne dessus.</param>
/// <param name="Type"><c>teams_formed</c>, <c>game_started</c> ou <c>game_completed</c>.</param>
/// <param name="Data">Le snapshot propre au type, sérialisé en snake_case.</param>
public sealed record WebhookDuBot(string EventId, string Type, DateTime OccurredAt, object Data);

/// <summary>L'issue d'une tentative de livraison d'un webhook.</summary>
public enum LivraisonWebhook
{
    /// <summary>Le bot l'a traité, ignoré, ou l'avait déjà traité (200).</summary>
    Livree,

    /// <summary>À retenter plus tard : déjà en cours (409), clé ou signature refusée (401), panne du bot (5xx), délai ou réseau.</summary>
    ARetenter,

    /// <summary>Refus définitif (enveloppe invalide…) : retenter ne changerait rien.</summary>
    Refusee
}

/// <summary>Le résultat d'une tentative de livraison, avec la raison quand elle n'est pas livrée.</summary>
public sealed record ResultatLivraison(LivraisonWebhook Issue, string? Raison = null);

/// <summary>L'état du bot, vu par l'API.</summary>
/// <param name="CleAcceptee">Null tant que le bot n'a rien répondu qui le dise.</param>
/// <param name="Probleme">Ce qui a empêché de lire <paramref name="Detail"/>, en clair ; null si tout a été lu.</param>
public sealed record SanteDuBot(bool Joignable, bool? CleAcceptee, string? Probleme, DetailDeLaSante? Detail);

/// <summary>Ce que le bot dit de lui-même.</summary>
/// <param name="SignatureOk">Le bot a reconnu la signature des webhooks.</param>
/// <param name="Serveur">Le nom du serveur Discord réglé dans le bot, null sinon.</param>
/// <param name="RetourOk">Le bot a réussi à appeler Shameless avec sa clé.</param>
public sealed record DetailDeLaSante(
    bool SignatureOk,
    bool DiscordConnecte,
    int? DiscordLatenceMs,
    string? Serveur,
    bool RetourOk,
    string? RetourErreur,
    IReadOnlyList<FonctionDuBot> Fonctions);

/// <summary>Une fonction du bot (annonces, votes, clips…), son salon et ce qui l'empêche de marcher.</summary>
public sealed record FonctionDuBot(string Cle, string Nom, bool Active, string? Salon, bool Ok, string? Probleme);

/// <summary>
/// Le bot Discord de l'Instance, appelé par l'API avec son identité machine API → bot (ADR 0013) :
/// candidats vocaux du Picker et webhooks signés HMAC.
/// </summary>
public interface IBotDiscord
{
    /// <summary>
    /// Qui est en vocal. Lève <see cref="BotIndisponibleException"/> si le bot n'est pas configuré, ne
    /// répond pas, refuse la clé ou n'est pas prêt.
    /// </summary>
    Task<CandidatsVocauxDuBot> GetCandidatsVocauxAsync(CancellationToken cancellationToken = default);

    /// <summary>
    /// La santé du bot. Une panne du bot est une réponse (avec son problème), pas une erreur ; lève
    /// <see cref="BotIndisponibleException"/> seulement si le bot n'est pas configuré.
    /// </summary>
    Task<SanteDuBot> GetSanteAsync(CancellationToken cancellationToken = default);

    /// <summary>Une tentative de livraison du webhook, signée avec un timestamp frais.</summary>
    Task<ResultatLivraison> EnvoyerWebhookAsync(WebhookDuBot webhook, CancellationToken cancellationToken = default);
}

/// <summary>Le bot Discord est indisponible : l'API répond 503 à la requête qui en a besoin.</summary>
public sealed class BotIndisponibleException(string message, Exception? innerException = null)
    : Exception(message, innerException);

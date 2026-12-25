using Shameless.Application.Entities;

namespace Shameless.Application.Interfaces;

/// <summary>L'outbox des webhooks vers le bot Discord.</summary>
public interface IEvenementBotRepository
{
    /// <summary>Ajoute l'événement ; enregistré avec les autres changements de la commande en cours.</summary>
    void Add(EvenementBot evenement);

    /// <summary>
    /// Les événements à livrer dont l'heure de tentative est passée, dans l'ordre où ils sont survenus,
    /// avec de quoi relire leur snapshot : Série et composition (comptes Discord liés), ou Game avec
    /// participants (comptes liés) et sa Série (games, composition).
    /// </summary>
    Task<List<EvenementBot>> GetALivrerAsync(DateTime maintenant);

    /// <summary>Les événements <c>captain_link</c> de la Série, un par Équipe ; aucun si elle est née sans bot lié.</summary>
    Task<List<EvenementBot>> GetLiensCapitaineAsync(int seriesId);

    Task<bool> TrySaveChangesAsync();
}

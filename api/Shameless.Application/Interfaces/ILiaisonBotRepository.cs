using Shameless.Application.Entities;

namespace Shameless.Application.Interfaces;

public interface ILiaisonBotRepository
{
    Task<LiaisonBot> GetAsync();

    /// <summary>Enregistre un nouveau code ; l'ancien ne vaut plus rien. La liaison en place ne bouge pas.</summary>
    Task EnregistrerCodeAsync(string empreinte, DateTime expireLe);

    /// <summary>
    /// Consomme le code et enregistre la liaison, en une seule instruction : un code ne sert qu'une fois.
    /// Faux si le code est inconnu, expiré ou déjà utilisé ; rien ne change alors.
    /// </summary>
    Task<bool> TryLierAsync(string empreinte, DateTime maintenant, string botUrl, string secrets);

    /// <summary>Efface la liaison et le code en attente.</summary>
    Task DelierAsync();
}

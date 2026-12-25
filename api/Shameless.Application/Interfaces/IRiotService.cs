using Shameless.Application.DTOs.Riot;
using Shameless.Application.Riot;

namespace Shameless.Application.Interfaces;

public interface IRiotService
{
    Task<string?> GetPuuidFromRiotIdAsync(string riotId);

    /// <summary>Les rangs actuels du compte, par file classée (SoloQ et Flex) ; null pour une file non classée.</summary>
    Task<RiotRanksDto> GetRanksFromPuuidAsync(string puuid);
    /// <summary>
    /// Le rôle et le champion les plus joués sur les 15 dernières parties de SoloQ ; null sans partie lisible.
    /// Lève une exception quand Riot échoue : l'appelant garde alors les anciens.
    /// </summary>
    Task<ProfilSoloQ> GetProfilSoloQAsync(string puuid);
    /// <summary>Le numéro de l'icône du compte. Lève une exception quand Riot échoue.</summary>
    Task<int?> GetIconeAsync(string puuid);
    Task<string?> GetRiotIdFromPuuidAsync(string puuid);

    /// <summary>Demande à Riot s'il accepte cette clé, sans la retenir : null si oui, sinon la cause.</summary>
    Task<CauseEchecRiot?> VerifierCleAsync(string cle);
}
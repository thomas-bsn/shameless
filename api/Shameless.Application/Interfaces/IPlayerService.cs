using Shameless.Application.DTOs.Players;

namespace Shameless.Application.Interfaces;

public enum PeakResult { Updated, PlayerNotFound, InvalidSeason }

public enum ModifierJoueurResult { Modifie, PlayerNotFound, CompteRiotIntrouvable, CompteRiotDejaPris }

public enum RetirerJoueurResult { Retire, PlayerNotFound, SerieEnCours }

public enum LinkResult { Linked, PlayerNotFound, AlreadyLinkedToAnotherPlayer, UserNotFound }

public interface IPlayerService
{
    Task<List<PlayerDto>> GetPlayersAsync();
    Task<PlayerDto?> GetPlayerAsync(int playerId);
    Task<RiotAccountPreview?> PreviewRiotAccountAsync(string riotId);
    Task<PlayerResponse> CreatePlayerAsync(string prenom, string riotId);
    Task RefreshAllRanksAsync();
    Task<PlayerDto?> GetPlayerByDiscordIdAsync(string discordUserId);
    Task<LinkResult> LinkPlayerAsync(string discordUserId, int playerId, string? username, string? avatarUrl);
    /// <summary>Retire seulement l'association entre l'Utilisateur et son Joueur ; false s'il n'en avait pas.</summary>
    Task<bool> UnlinkPlayerAsync(string discordUserId);
    /// <summary>
    /// Un Administrateur change le prénom et le Compte Riot. Un autre compte remplace le PUUID, puis les rangs et le
    /// rôle sont relus ; les games jouées et le cost restent au Joueur.
    /// </summary>
    Task<ModifierJoueurResult> ModifierAsync(int playerId, string prenom, string riotId);
    /// <summary>
    /// Un Administrateur retire ce Joueur : plus de fiche, plus de place dans le Picker ni les classements, Discord
    /// déliés. Ses games restent, et <see cref="CreatePlayerAsync"/> avec le même Compte Riot le fait revenir.
    /// Refusé tant qu'il est dans une Série en cours.
    /// </summary>
    Task<RetirerJoueurResult> RetirerAsync(int playerId);
    /// <summary>Un Administrateur lie un Utilisateur déjà connu à ce Joueur ; il n'en crée jamais.</summary>
    Task<LinkResult> LinkUserToPlayerAsync(long discordId, int playerId);
    /// <summary>Un Administrateur délie cet Utilisateur de ce Joueur ; false s'il ne lui est pas lié.</summary>
    Task<bool> UnlinkUserFromPlayerAsync(long discordId, int playerId);
    Task<PeakResult> UpdatePeakAsync(string discordUserId, string? peakTier, int? peakDivision, string? peakSeason, int peakLp);
    Task<PeakResult> UpdatePeakForPlayerAsync(int playerId, string? peakTier, int? peakDivision, string? peakSeason, int peakLp);
    Task RefreshAllMainRolesAsync();
    /// <summary>Relit les rangs et recalcule le rôle principal d'un joueur ; null si le joueur n'existe pas.</summary>
    Task<Shameless.Application.Riot.ResultatActualisationJoueur?> RefreshRiotAsync(int playerId);
    Task RefreshRiotIdsAsync();
}
using System.Text.Json.Serialization;
using Shameless.Application.Interfaces;

namespace Shameless.Application.Services;

/// <summary>Où en est le lien entre l'Utilisateur du Companion et un Joueur.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<LienDuCompanion>))]
public enum LienDuCompanion
{
    /// <summary>Lié à personne, et le compte LoL ouvert n'est celui d'aucun Joueur (ou la personne a refusé).</summary>
    Aucun,
    Lie,
    /// <summary>Lié à l'instant par cet appel : le Companion propose de revenir en arrière.</summary>
    VientDEtreLie,
    /// <summary>Le Joueur du compte LoL ouvert a déjà un Discord : on demande au lieu de lier.</summary>
    AConfirmer
}

/// <summary>Ce que le Companion connecté doit savoir (ADR 0028).</summary>
/// <param name="Pseudo">Le pseudo Discord de l'Utilisateur.</param>
/// <param name="Joueur">Le prénom du Joueur lié, ou de celui à confirmer.</param>
/// <param name="Code">Le Code Companion de la Série en cours où il joue, null s'il n'y en a pas.</param>
public sealed record CompteDuCompanion(string? Pseudo, string? Joueur, LienDuCompanion Lien, string? Code);

/// <summary>Le Companion connecté avec Discord (ADR 0028) : il lie son Utilisateur au Joueur du compte LoL ouvert, et trouve sa Série.</summary>
public sealed class CompteCompanionService(
    IUserRepository users, IPlayerRepository players, IBestOfSeriesRepository series, IPlayerService joueurs)
{
    /// <param name="puuid">Le compte ouvert dans le client LoL, null s'il est fermé.</param>
    /// <param name="lier">null : lier si rien ne s'y oppose ; true : la personne a confirmé ; false : elle a refusé.</param>
    /// <returns>null si l'Utilisateur n'existe pas.</returns>
    public async Task<CompteDuCompanion?> LireAsync(long discordId, string? puuid, bool? lier)
    {
        if (await users.GetByDiscordIdAsync(discordId) is not { } user) return null;

        var ouvert = puuid is null ? null : (await players.GetByPuuidsAsync([puuid])).FirstOrDefault(p => p.RetireLe is null);
        var lie = user.PlayerId;
        var lien = lie is null ? LienDuCompanion.Aucun : LienDuCompanion.Lie;
        if (lie is null && ouvert is not null && lier != false)
        {
            if (lier == true || await players.GetWithUserAsync(ouvert.Id) is { Users.Count: 0 })
            {
                await joueurs.LinkPlayerAsync(discordId.ToString(), ouvert.Id, user.DiscordUsername, user.AvatarUrl);
                lie = ouvert.Id;
                lien = LienDuCompanion.VientDEtreLie;
            }
            else
            {
                lien = LienDuCompanion.AConfirmer;
            }
        }

        // Le compte ouvert d'abord : sur un PC prêté, c'est lui qui joue. Sinon le Joueur lié, pour un second compte LoL.
        var code = ouvert is null ? null : await series.GetCodeCompanionDuJoueurAsync(ouvert.Id);
        if (code is null && lie is { } id) code = await series.GetCodeCompanionDuJoueurAsync(id);

        var joueur = lien == LienDuCompanion.AConfirmer ? ouvert : lie is { } lieId ? await players.GetByIdAsync(lieId) : null;
        return new CompteDuCompanion(user.DiscordUsername, joueur?.Prenom, lien, code);
    }
}

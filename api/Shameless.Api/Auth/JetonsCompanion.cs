using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;

namespace Shameless.Api.Auth;

/// <summary>
/// Les jetons du Companion connecté avec Discord (ADR 0028), chiffrés avec les clés du cookie de session : rien en base.
/// Le navigateur ne transporte qu'un billet de deux minutes, inutilisable sans le secret resté dans le Companion.
/// </summary>
public sealed class JetonsCompanion(IDataProtectionProvider protection)
{
    private static readonly TimeSpan DureeDuBillet = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan DureeDuJeton = TimeSpan.FromDays(365);

    private readonly ITimeLimitedDataProtector _billets = protection.CreateProtector("Shameless.Companion.Billet").ToTimeLimitedDataProtector();
    private readonly ITimeLimitedDataProtector _jetons = protection.CreateProtector("Shameless.Companion.Jeton").ToTimeLimitedDataProtector();

    /// <param name="defi">Le SHA-256 (base64url) du secret du Companion.</param>
    public string CreerBillet(long discordId, string defi) => _billets.Protect($"{discordId}:{defi}", DureeDuBillet);

    /// <summary>Le jeton de ce billet, ou null si le billet a expiré ou si le secret n'est pas le bon.</summary>
    public string? Echanger(string billet, string secret)
    {
        if (Lire(_billets, billet)?.Split(':') is not [var discordId, var defi]) return null;
        var attendu = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));
        return CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(attendu), Encoding.ASCII.GetBytes(defi))
            ? _jetons.Protect(discordId, DureeDuJeton)
            : null;
    }

    /// <summary>L'identifiant Discord de l'en-tête <c>Authorization: Bearer</c>, ou null si le jeton est absent, faux ou expiré.</summary>
    public long? DiscordId(HttpRequest requete) =>
        requete.Headers.Authorization.ToString() is ['B', 'e', 'a', 'r', 'e', 'r', ' ', .. var jeton] && long.TryParse(Lire(_jetons, jeton), out var id) ? id : null;

    private static string? Lire(ITimeLimitedDataProtector protecteur, string valeur)
    {
        try { return protecteur.Unprotect(valeur); }
        catch (CryptographicException) { return null; }
    }
}

using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Logging;
using Shameless.Application.Bot;
using Shameless.Application.Interfaces;

namespace Shameless.Application.Services;

/// <param name="Code">Ce que le Superadministrateur colle dans Uchuu : l'adresse de l'API et un secret à usage unique.</param>
public sealed record CodeDeLiaison(string Code, DateTime ExpireLe);

/// <param name="Url">L'adresse du bot en service, null si aucun bot n'est lié.</param>
/// <param name="LieeLe">La date de la liaison faite depuis l'onglet, null sinon.</param>
/// <param name="CodeExpireLe">La fin de validité du code qui attend d'être collé dans Uchuu, null sans code.</param>
public sealed record EtatDeLaLiaison(SourceDeLaLiaison Source, string? Url, DateTime? LieeLe, DateTime? CodeExpireLe);

/// <summary>Lier Uchuu par un code à usage unique, relire la liaison au démarrage, délier (ADR 0024).</summary>
public sealed class LiaisonBotService(
    ILiaisonBotRepository liaisons,
    ReglagesDuBot reglages,
    IDataProtectionProvider protection,
    TimeProvider clock,
    ILogger<LiaisonBotService> logger)
{
    private static readonly TimeSpan DureeDuCode = TimeSpan.FromMinutes(10);

    private readonly IDataProtector _protecteur = protection.CreateProtector("Shameless.LiaisonBot.v1");

    public async Task<EtatDeLaLiaison> GetEtatAsync()
    {
        var liaison = await liaisons.GetAsync();
        return new EtatDeLaLiaison(
            reglages.Source,
            reglages.Source == SourceDeLaLiaison.Aucune ? null : reglages.Url,
            reglages.Source == SourceDeLaLiaison.Onglet ? liaison.LieeLe : null,
            liaison.CodeExpireLe > Maintenant() ? liaison.CodeExpireLe : null);
    }

    /// <summary>Un nouveau code annule l'ancien. La liaison en place reste valable jusqu'à l'échange.</summary>
    public async Task<CommandResult<CodeDeLiaison>> CreerCodeAsync()
    {
        if (reglages.WebUrl is not { } webUrl)
            return CommandResult<CodeDeLiaison>.Conflict(
                "L'adresse publique de Shameless n'est pas configurée : renseigne SHAMELESS_WEB_URL, puis redémarre l'API.");

        var secret = Secret();
        var expireLe = Maintenant() + DureeDuCode;
        // À la seconde : la date relue en base est identique à celle renvoyée ici.
        expireLe = expireLe.AddTicks(-(expireLe.Ticks % TimeSpan.TicksPerSecond));
        await liaisons.EnregistrerCodeAsync(Empreinte(secret), expireLe);
        var contenu = JsonSerializer.SerializeToUtf8Bytes(new { v = 1, api = $"{webUrl}/api", code = secret });
        return CommandResult<CodeDeLiaison>.Ok(new CodeDeLiaison(Base64Url.EncodeToString(contenu), expireLe));
    }

    /// <summary>Échange le code contre trois secrets neufs, appliqués aussitôt. Null si le code est faux, expiré ou déjà utilisé.</summary>
    public async Task<SecretsDuBot?> EchangerAsync(string code, string botUrl)
    {
        var secrets = new SecretsDuBot(Secret(), Secret(), Secret());
        await reglages.Verrou.WaitAsync();
        try
        {
            if (!await liaisons.TryLierAsync(Empreinte(code), Maintenant(), botUrl, _protecteur.Protect(JsonSerializer.Serialize(secrets))))
                return null;

            reglages.Appliquer(botUrl, secrets);
        }
        finally
        {
            reglages.Verrou.Release();
        }
        logger.LogInformation("Uchuu est lié à l'adresse {BotUrl}.", botUrl);
        return secrets;
    }

    /// <summary>Oublie la liaison et le code en attente ; les variables d'environnement, s'il y en a, reprennent.</summary>
    public async Task DelierAsync()
    {
        await reglages.Verrou.WaitAsync();
        try
        {
            await liaisons.DelierAsync();
            reglages.RevenirAuxVariables();
        }
        finally
        {
            reglages.Verrou.Release();
        }
    }

    /// <summary>Au démarrage : applique la liaison enregistrée. Illisible (clés de chiffrement perdues), elle est ignorée.</summary>
    public async Task ChargerAsync()
    {
        var liaison = await liaisons.GetAsync();
        if (liaison is not { BotUrl: { } botUrl, Secrets: { } proteges }) return;
        try
        {
            reglages.Appliquer(botUrl, JsonSerializer.Deserialize<SecretsDuBot>(_protecteur.Unprotect(proteges))!);
        }
        catch (Exception ex) when (ex is CryptographicException or JsonException)
        {
            logger.LogError(ex, "La liaison avec Uchuu est indéchiffrable : elle est ignorée. Lie le bot à nouveau dans Admin > Bot.");
        }
    }

    private static string Secret() => RandomNumberGenerator.GetHexString(64, lowercase: true);

    private static string Empreinte(string code) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(code)));

    private DateTime Maintenant() => clock.GetUtcNow().UtcDateTime;
}

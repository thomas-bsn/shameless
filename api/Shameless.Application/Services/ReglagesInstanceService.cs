using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Logging;
using Shameless.Application.Interfaces;
using Shameless.Application.Riot;

namespace Shameless.Application.Services;

/// <summary>Un réglage : la valeur en service, et le repli (variable ou valeur par défaut) auquel il peut revenir.</summary>
public sealed record Reglage<T>(T Valeur, T Repli, bool Personnalise);

/// <summary>Un réglage chiffré, avec les bornes acceptées.</summary>
public sealed record ReglageBorne(int Valeur, int Repli, bool Personnalise, int Min, int Max);

public enum SourceDeLaCleRiot { Aucune, Variable, Reglages }

/// <summary>Ce qu'on dit de la clé Riot : jamais la clé, même masquée.</summary>
/// <param name="VariableDisponible">Une variable d'environnement donne une clé, à laquelle on peut revenir.</param>
public sealed record CleRiotDeLInstance(bool EnPlace, SourceDeLaCleRiot Source, bool VariableDisponible);

public sealed record ReglagesDeLInstance(
    CleRiotDeLInstance CleRiot,
    Reglage<bool> ActualisationActive,
    ReglageBorne ActualisationHeures,
    ReglageBorne FermetureSoireeMinutes,
    ReglageBorne DureeDuVoteMinutes,
    ReglageBorne TailleMaxClipMo,
    Reglage<string> FuseauHoraire);

/// <summary>Les réglages voulus ; null : revenir au repli.</summary>
public sealed record ReglagesVoulus(
    bool? ActualisationActive,
    int? ActualisationHeures,
    int? FermetureSoireeMinutes,
    int? DureeDuVoteMinutes,
    int? TailleMaxClipMo,
    string? FuseauHoraire);

public enum EtatDeLaCleRiot
{
    Absente,
    Valide,

    /// <summary>Riot répond 401 ou 403.</summary>
    Refusee,

    /// <summary>Riot est en panne, injoignable ou limite les requêtes : on ne sait pas.</summary>
    NonVerifiee
}

public sealed record SanteDeLaCleRiot(EtatDeLaCleRiot Etat);

/// <summary>Lire et changer les réglages de l'Instance sans redéployer (ADR 0025).</summary>
public sealed partial class ReglagesInstanceService(
    IReglagesInstanceRepository reglages,
    ReglagesEnService enService,
    IRiotService riot,
    IDataProtectionProvider protection,
    ILogger<ReglagesInstanceService> logger)
{
    private static readonly (int Min, int Max) BornesHeures = (1, 168), BornesFermeture = (30, 1440), BornesVote = (1, 120), BornesClip = (1, 2048);

    private readonly IDataProtector _protecteur = protection.CreateProtector("Shameless.ReglagesInstance.CleRiot.v1");

    public async Task<ReglagesDeLInstance> GetAsync()
    {
        var r = await reglages.GetAsync();
        var replis = enService.Replis;
        var source = enService.Cle is null ? SourceDeLaCleRiot.Aucune
            : enService.Cle == enService.CleDeLaVariable ? SourceDeLaCleRiot.Variable
            : SourceDeLaCleRiot.Reglages;
        return new ReglagesDeLInstance(
            new CleRiotDeLInstance(enService.Cle is not null, source, enService.CleDeLaVariable is not null),
            new Reglage<bool>(r.ActualisationActive ?? replis.Active, replis.Active, r.ActualisationActive is not null),
            Borne(r.ActualisationHeures, replis.Heures, BornesHeures),
            Borne(r.FermetureSoireeMinutes, replis.FermetureMinutes, BornesFermeture),
            Borne(r.DureeDuVoteMinutes, replis.VoteMinutes, BornesVote),
            Borne(r.TailleMaxClipMo, replis.ClipMo, BornesClip),
            new Reglage<string>(r.FuseauHoraire ?? replis.Fuseau, replis.Fuseau, r.FuseauHoraire is not null));
    }

    public async Task<CommandResult<ReglagesDeLInstance>> ModifierAsync(ReglagesVoulus voulus)
    {
        var refus = Refus(voulus.ActualisationHeures, BornesHeures, "L'actualisation automatique", "heures")
            ?? Refus(voulus.FermetureSoireeMinutes, BornesFermeture, "La fermeture automatique d'une soirée", "minutes")
            ?? Refus(voulus.DureeDuVoteMinutes, BornesVote, "La durée du vote", "minutes")
            ?? Refus(voulus.TailleMaxClipMo, BornesClip, "La taille maximale d'un clip", "Mo")
            ?? (voulus.FuseauHoraire is { } fuseau && !EstUnFuseauIana(fuseau)
                ? "Ce fuseau horaire est inconnu. Utilise un nom comme Europe/Paris." : null);
        if (refus is not null) return CommandResult<ReglagesDeLInstance>.Invalid(refus);

        await reglages.ModifierAsync(r =>
        {
            r.ActualisationActive = voulus.ActualisationActive;
            r.ActualisationHeures = voulus.ActualisationHeures;
            r.FermetureSoireeMinutes = voulus.FermetureSoireeMinutes;
            r.DureeDuVoteMinutes = voulus.DureeDuVoteMinutes;
            r.TailleMaxClipMo = voulus.TailleMaxClipMo;
            r.FuseauHoraire = voulus.FuseauHoraire;
        });
        return await RelireAsync();
    }

    /// <summary>Fait vérifier la clé par Riot, puis la garde. Refusée ou pas vérifiable, rien ne change.</summary>
    public async Task<CommandResult<ReglagesDeLInstance>> EnregistrerCleAsync(string saisie)
    {
        var cle = saisie.Trim();
        if (!FormatDeLaCle().IsMatch(cle))
            return CommandResult<ReglagesDeLInstance>.Invalid("Ce n'est pas une clé Riot : elle commence par « RGAPI- », sans espace.");

        switch (await riot.VerifierCleAsync(cle))
        {
            case null:
                await reglages.ModifierAsync(r => r.CleRiot = _protecteur.Protect(cle));
                return await RelireAsync();
            case CauseEchecRiot.CleRefusee:
                return CommandResult<ReglagesDeLInstance>.Invalid("Riot refuse cette clé : elle est fausse ou expirée. Elle n'est pas enregistrée.");
            default:
                return CommandResult<ReglagesDeLInstance>.Indisponible(
                    "Riot ne répond pas comme prévu, la clé n'a pas pu être vérifiée. Elle n'est pas enregistrée : réessaie plus tard.");
        }
    }

    /// <summary>Plus aucune clé, même si une variable en donne une : l'actualisation s'arrête.</summary>
    public async Task<ReglagesDeLInstance> RetirerCleAsync()
    {
        await reglages.ModifierAsync(r => r.CleRiot = enService.CleDeLaVariable is null ? null : "");
        return (await RelireAsync()).Value!;
    }

    /// <summary>Oublie la clé enregistrée : celle de la variable reprend.</summary>
    public async Task<ReglagesDeLInstance> ReprendreLaVariableAsync()
    {
        await reglages.ModifierAsync(r => r.CleRiot = null);
        return (await RelireAsync()).Value!;
    }

    public async Task<SanteDeLaCleRiot> VerifierCleEnPlaceAsync() =>
        new(enService.Cle is not { } cle ? EtatDeLaCleRiot.Absente
            : await riot.VerifierCleAsync(cle) switch
            {
                null => EtatDeLaCleRiot.Valide,
                CauseEchecRiot.CleRefusee => EtatDeLaCleRiot.Refusee,
                _ => EtatDeLaCleRiot.NonVerifiee
            });

    /// <summary>Applique les réglages en base : au démarrage, puis après chaque changement.</summary>
    public async Task ChargerAsync()
    {
        var r = await reglages.GetAsync();
        enService.Appliquer(r, r.CleRiot switch
        {
            null => enService.CleDeLaVariable,
            "" => null,
            var protegee => Dechiffrer(protegee) ?? enService.CleDeLaVariable
        });
    }

    private string? Dechiffrer(string protegee)
    {
        try
        {
            return _protecteur.Unprotect(protegee);
        }
        catch (CryptographicException ex)
        {
            logger.LogError(ex, "La clé Riot enregistrée est indéchiffrable : elle est ignorée. Saisis-la à nouveau dans Admin > Réglages.");
            return null;
        }
    }

    private async Task<CommandResult<ReglagesDeLInstance>> RelireAsync()
    {
        await ChargerAsync();
        return CommandResult<ReglagesDeLInstance>.Ok(await GetAsync());
    }

    private static ReglageBorne Borne(int? valeur, int repli, (int Min, int Max) bornes) =>
        new(valeur ?? repli, repli, valeur is not null, bornes.Min, bornes.Max);

    private static string? Refus(int? valeur, (int Min, int Max) bornes, string quoi, string unite) =>
        valeur < bornes.Min || valeur > bornes.Max ? $"{quoi} se règle entre {bornes.Min} et {bornes.Max} {unite}." : null;

    // Un nom Windows (« Romance Standard Time ») est trouvé aussi, mais n'est pas un nom IANA.
    private static bool EstUnFuseauIana(string id) => TimeZoneInfo.TryFindSystemTimeZoneById(id, out var fuseau) && fuseau.HasIanaId;

    [GeneratedRegex(@"\ARGAPI-[0-9A-Za-z-]{1,100}\z")]
    private static partial Regex FormatDeLaCle();
}

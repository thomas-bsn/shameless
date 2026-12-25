using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Logging;
using Shameless.Application.Entities;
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
    Reglage<string> FuseauHoraire,
    Reglage<bool> SitePublic,
    Reglage<bool> FondEnClips,
    Reglage<bool> ThemeNoel);

/// <summary>Les réglages voulus ; null : revenir au repli.</summary>
public sealed record ReglagesVoulus(
    bool? ActualisationActive,
    int? ActualisationHeures,
    int? FermetureSoireeMinutes,
    int? DureeDuVoteMinutes,
    int? TailleMaxClipMo,
    string? FuseauHoraire,
    bool? SitePublic,
    bool? FondEnClips,
    bool? ThemeNoel);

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
        var r = await LireAsync();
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
            new Reglage<string>(r.FuseauHoraire ?? replis.Fuseau, replis.Fuseau, r.FuseauHoraire is not null),
            new Reglage<bool>(r.SitePublic ?? replis.SitePublic, replis.SitePublic, r.SitePublic is not null),
            new Reglage<bool>(r.FondEnClips ?? replis.FondEnClips, replis.FondEnClips, r.FondEnClips is not null),
            new Reglage<bool>(r.ThemeNoel ?? replis.ThemeNoel, replis.ThemeNoel, r.ThemeNoel is not null));
    }

    public async Task<CommandResult<ReglagesDeLInstance>> ModifierAsync(ReglagesVoulus voulus)
    {
        var refus = RefusDesHeures(voulus.ActualisationHeures)
            ?? RefusDeLaFermeture(voulus.FermetureSoireeMinutes)
            ?? RefusDuVote(voulus.DureeDuVoteMinutes)
            ?? RefusDuClip(voulus.TailleMaxClipMo)
            ?? RefusDuFuseau(voulus.FuseauHoraire);
        if (refus is not null) return CommandResult<ReglagesDeLInstance>.Invalid(refus);

        return CommandResult<ReglagesDeLInstance>.Ok(await AppliquerAsync(r =>
        {
            r.ActualisationActive = voulus.ActualisationActive;
            r.ActualisationHeures = voulus.ActualisationHeures;
            r.FermetureSoireeMinutes = voulus.FermetureSoireeMinutes;
            r.DureeDuVoteMinutes = voulus.DureeDuVoteMinutes;
            r.TailleMaxClipMo = voulus.TailleMaxClipMo;
            r.FuseauHoraire = voulus.FuseauHoraire;
            r.SitePublic = voulus.SitePublic;
            r.FondEnClips = voulus.FondEnClips;
            r.ThemeNoel = voulus.ThemeNoel;
        }));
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
                return CommandResult<ReglagesDeLInstance>.Ok(await AppliquerAsync(r => r.CleRiot = _protecteur.Protect(cle)));
            case CauseEchecRiot.CleRefusee:
                return CommandResult<ReglagesDeLInstance>.Invalid("Riot refuse cette clé : elle est fausse ou expirée. Elle n'est pas enregistrée.");
            default:
                return CommandResult<ReglagesDeLInstance>.Indisponible(
                    "Riot ne répond pas comme prévu, la clé n'a pas pu être vérifiée. Elle n'est pas enregistrée : réessaie plus tard.");
        }
    }

    /// <summary>Plus aucune clé, même si une variable en donne une : l'actualisation s'arrête.</summary>
    public Task<ReglagesDeLInstance> RetirerCleAsync() =>
        AppliquerAsync(r => r.CleRiot = enService.CleDeLaVariable is null ? null : "");

    /// <summary>Oublie la clé enregistrée : celle de la variable reprend.</summary>
    public Task<ReglagesDeLInstance> ReprendreLaVariableAsync() => AppliquerAsync(r => r.CleRiot = null);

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
        var r = await LireAsync();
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

    private async Task<ReglagesDeLInstance> AppliquerAsync(Action<ReglagesInstance> modifier)
    {
        await enService.Verrou.WaitAsync();
        try
        {
            await reglages.ModifierAsync(modifier);
            await ChargerAsync();
            return await GetAsync();
        }
        finally
        {
            enService.Verrou.Release();
        }
    }

    /// <summary>La ligne en base ; une valeur devenue invalide y est lue comme absente, son repli sert.</summary>
    private async Task<ReglagesInstance> LireAsync()
    {
        var r = await reglages.GetAsync();
        if (Ignore(RefusDesHeures(r.ActualisationHeures))) r.ActualisationHeures = null;
        if (Ignore(RefusDeLaFermeture(r.FermetureSoireeMinutes))) r.FermetureSoireeMinutes = null;
        if (Ignore(RefusDuVote(r.DureeDuVoteMinutes))) r.DureeDuVoteMinutes = null;
        if (Ignore(RefusDuClip(r.TailleMaxClipMo))) r.TailleMaxClipMo = null;
        if (Ignore(RefusDuFuseau(r.FuseauHoraire))) r.FuseauHoraire = null;
        return r;
    }

    private bool Ignore(string? refus)
    {
        if (refus is null) return false;
        logger.LogError("Un réglage enregistré est invalide, sa valeur par défaut le remplace. {Refus}", refus);
        return true;
    }

    private static ReglageBorne Borne(int? valeur, int repli, (int Min, int Max) bornes) =>
        new(valeur ?? repli, repli, valeur is not null, bornes.Min, bornes.Max);

    private static string? Refus(int? valeur, (int Min, int Max) bornes, string quoi, string unite) =>
        valeur < bornes.Min || valeur > bornes.Max ? $"{quoi} se règle entre {bornes.Min} et {bornes.Max} {unite}." : null;

    private static string? RefusDesHeures(int? valeur) => Refus(valeur, BornesHeures, "L'actualisation automatique", "heures");
    private static string? RefusDeLaFermeture(int? valeur) => Refus(valeur, BornesFermeture, "La fermeture automatique d'une soirée", "minutes");
    private static string? RefusDuVote(int? valeur) => Refus(valeur, BornesVote, "La durée du vote", "minutes");
    private static string? RefusDuClip(int? valeur) => Refus(valeur, BornesClip, "La taille maximale d'un clip", "Mo");
    private static string? RefusDuFuseau(string? id) =>
        id is null || EstUnFuseauIana(id) ? null : "Ce fuseau horaire est inconnu. Utilise un nom comme Europe/Paris.";

    // Un nom Windows (« Romance Standard Time ») est trouvé aussi, mais n'est pas un nom IANA.
    private static bool EstUnFuseauIana(string id) => TimeZoneInfo.TryFindSystemTimeZoneById(id, out var fuseau) && fuseau.HasIanaId;

    [GeneratedRegex(@"\ARGAPI-[0-9A-Za-z-]{1,100}\z")]
    private static partial Regex FormatDeLaCle();
}

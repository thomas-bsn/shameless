using Microsoft.Extensions.Options;

namespace Shameless.Application.Bot;

/// <summary>D'où viennent les réglages du bot en service.</summary>
public enum SourceDeLaLiaison
{
    /// <summary>Aucun bot lié.</summary>
    Aucune,

    /// <summary>Les variables d'environnement (ADR 0016).</summary>
    Variables,

    /// <summary>Un code échangé depuis Admin > Bot (ADR 0024).</summary>
    Onglet
}

/// <summary>Les trois secrets partagés avec Uchuu, équivalents des variables de l'ADR 0016.</summary>
public sealed record SecretsDuBot(string BotApiKey, string WebhookSecret, string BotToApiKey);

/// <summary>
/// Change les réglages du bot à chaud : <see cref="BotOptions"/> est un objet unique, partagé par tous ses
/// lecteurs. Les valeurs des variables sont gardées pour y revenir.
/// </summary>
/// <remarks>shortcut: les quatre valeurs changent l'une après l'autre, à remplacer par un échange d'un bloc si un appel parti pendant une liaison pose problème.</remarks>
public sealed class ReglagesDuBot(IOptions<BotOptions> options)
{
    private readonly BotOptions _options = options.Value;
    private readonly (string? Url, string? OutboundApiKey, string? WebhookSecret, string? ApiKey) _variables =
        (options.Value.Url, options.Value.OutboundApiKey, options.Value.WebhookSecret, options.Value.ApiKey);
    private bool _lieParOnglet;

    /// <summary>Tenu pendant « écrire en base puis appliquer » : deux changements simultanés ne se croisent pas.</summary>
    public SemaphoreSlim Verrou { get; } = new(1, 1);

    public SourceDeLaLiaison Source =>
        _lieParOnglet ? SourceDeLaLiaison.Onglet
        : string.IsNullOrWhiteSpace(_options.Url) ? SourceDeLaLiaison.Aucune
        : SourceDeLaLiaison.Variables;

    public string? Url => _options.Url;

    /// <summary>L'adresse publique du site, sans « / » final ; null si elle n'est pas configurée.</summary>
    public string? WebUrl => string.IsNullOrWhiteSpace(_options.WebUrl) ? null : _options.WebUrl.TrimEnd('/');

    public void Appliquer(string botUrl, SecretsDuBot secrets)
    {
        (_options.Url, _options.OutboundApiKey, _options.WebhookSecret, _options.ApiKey) =
            (botUrl, secrets.BotApiKey, secrets.WebhookSecret, secrets.BotToApiKey);
        _lieParOnglet = true;
    }

    public void RevenirAuxVariables()
    {
        (_options.Url, _options.OutboundApiKey, _options.WebhookSecret, _options.ApiKey) = _variables;
        _lieParOnglet = false;
    }
}

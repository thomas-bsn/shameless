using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Shameless.Application.Interfaces;

namespace Shameless.Infrastructure.Integrations.DataDragon;

/// <summary>
/// Le catalogue des champions lu sur Data Dragon (données statiques publiques, sans clé Riot) :
/// la dernière version de versions.json, puis son champion.json. Gardé en mémoire quelques heures.
/// Toute panne de Data Dragon (erreur HTTP, délai dépassé, réponse illisible ou vide) devient une
/// <see cref="CatalogueIndisponibleException"/>.
/// </summary>
public sealed class DataDragonChampionCatalog : IChampionCatalog
{
    public const string HttpClientName = "DataDragon";
    public static readonly Uri BaseAddress = new("https://ddragon.leagueoflegends.com/");

    /// <summary>
    /// OP.GG : les voies où chaque champion se joue vraiment sur le patch en cours, que Data Dragon ne donne pas.
    /// C'est l'API de leur site, sans clé ni documentation.
    /// </summary>
    public const string OpggHttpClientName = "OpggChampions";
    public static readonly Uri OpggBaseAddress = new("https://lol-api-champion.op.gg/");
    private const string OpggChemin = "api/global/champions/ranked?tier=emerald_plus";
    // Sans les voies ou sans Data Dragon, on réessaie bientôt plutôt que d'attendre six heures.
    private static readonly TimeSpan DelaiApresPanne = TimeSpan.FromMinutes(5);
    private const string Langue = "fr_FR";
    private static readonly TimeSpan DureeDuCache = TimeSpan.FromHours(6);

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly TimeProvider _clock;
    private readonly SemaphoreSlim _lock = new(1, 1);
    private IReadOnlyList<Champion>? _champions;
    private DateTimeOffset _expiration;

    public DataDragonChampionCatalog(IHttpClientFactory httpClientFactory, TimeProvider clock)
    {
        _httpClientFactory = httpClientFactory;
        _clock = clock;
    }

    public async Task<IReadOnlyList<Champion>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        if (_champions is { } enCache)
        {
            // Périmé : servi quand même, relu en fond. Un ban n'attend jamais Data Dragon ni OP.GG.
            if (_clock.GetUtcNow() >= _expiration && _lock.Wait(0, CancellationToken.None)) _ = RafraichirAsync();
            return enCache;
        }

        await _lock.WaitAsync(cancellationToken);
        try
        {
            return _champions ?? await ChargerAsync(cancellationToken);
        }
        finally
        {
            _lock.Release();
        }
    }

    /// <summary>Relit le catalogue en fond, verrou déjà pris. En panne, l'ancien reste et on réessaie bientôt.</summary>
    private async Task RafraichirAsync()
    {
        try
        {
            await ChargerAsync(CancellationToken.None);
        }
        catch (CatalogueIndisponibleException)
        {
            _expiration = _clock.GetUtcNow() + DelaiApresPanne;
        }
        finally
        {
            _lock.Release();
        }
    }

    private async Task<IReadOnlyList<Champion>> ChargerAsync(CancellationToken cancellationToken)
    {
        var champions = await LoadOrThrowIndisponibleAsync(cancellationToken);
        var voies = await LoadVoiesAsync(cancellationToken);
        _champions = champions
            .Select(c => c with { Voies = voies.GetValueOrDefault(c.Key, []) })
            .ToList();
        _expiration = _clock.GetUtcNow() + (voies.Count > 0 ? DureeDuCache : DelaiApresPanne);
        return _champions;
    }

    private async Task<IReadOnlyList<Champion>> LoadOrThrowIndisponibleAsync(CancellationToken cancellationToken)
    {
        try
        {
            return await LoadAsync(cancellationToken);
        }
        catch (Exception e) when (e is HttpRequestException or System.Text.Json.JsonException
                                      || (e is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new CatalogueIndisponibleException("Data Dragon est injoignable ou sa réponse est illisible.", e);
        }
    }

    private async Task<IReadOnlyList<Champion>> LoadAsync(CancellationToken cancellationToken)
    {
        var http = _httpClientFactory.CreateClient(HttpClientName);

        var versions = await http.GetFromJsonAsync<List<string>>("api/versions.json", cancellationToken);
        var version = versions?.FirstOrDefault()
            ?? throw new CatalogueIndisponibleException("Data Dragon n'a renvoyé aucune version.");

        var catalogue = await http.GetFromJsonAsync<ChampionFile>(
            $"cdn/{version}/data/{Langue}/champion.json", cancellationToken);
        if (catalogue?.Data is not { Count: > 0 } data)
            throw new CatalogueIndisponibleException($"Data Dragon n'a renvoyé aucun champion pour la version {version}.");

        return data.Values
            .Select(c => new Champion(
                c.Id,
                c.Key,
                c.Name,
                new Uri(http.BaseAddress ?? BaseAddress, $"cdn/{version}/img/champion/{c.Image.Full}").ToString(),
                []))
            .OrderBy(c => c.Name, StringComparer.Create(System.Globalization.CultureInfo.GetCultureInfo("fr-FR"), ignoreCase: true))
            .ToList();
    }

    /// <summary>
    /// Les voies d'OP.GG par clé Riot du champion, la plus jouée d'abord. Toute panne d'OP.GG (réseau, délai, réponse illisible)
    /// donne un dictionnaire vide : le catalogue reste servi, les champions sont alors visibles sous toutes les voies.
    /// </summary>
    private async Task<Dictionary<string, IReadOnlyList<string>>> LoadVoiesAsync(CancellationToken cancellationToken)
    {
        try
        {
            var http = _httpClientFactory.CreateClient(OpggHttpClientName);
            var fichier = await http.GetFromJsonAsync<OpggFile>(
                new Uri(http.BaseAddress ?? OpggBaseAddress, OpggChemin), cancellationToken);

            var voies = new Dictionary<string, IReadOnlyList<string>>();
            foreach (var entree in fichier?.Data ?? [])
            {
                var noms = (entree.Positions ?? [])
                    .Select(p => NomDeVoie(p.Name)).OfType<string>().Distinct().ToList();
                if (noms.Count > 0) voies[entree.Id.ToString()] = noms;
            }
            return voies;
        }
        catch (Exception e) when (e is HttpRequestException or System.Text.Json.JsonException or NotSupportedException
                                      || (e is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return [];
        }
    }

    private static string? NomDeVoie(string position) => position.ToUpperInvariant() switch
    {
        "TOP" => Voies.Top,
        "JUNGLE" => Voies.Jungle,
        "MID" => Voies.Mid,
        "ADC" => Voies.Adc,
        "SUPPORT" => Voies.Support,
        _ => null
    };

    private sealed record OpggFile([property: JsonPropertyName("data")] List<OpggEntry>? Data);

    private sealed record OpggEntry(
        [property: JsonPropertyName("id")] int Id,
        [property: JsonPropertyName("positions")] List<OpggPosition>? Positions);

    private sealed record OpggPosition([property: JsonPropertyName("name")] string Name);

    private sealed record ChampionFile([property: JsonPropertyName("data")] Dictionary<string, ChampionEntry>? Data);

    private sealed record ChampionEntry(
        [property: JsonPropertyName("id")] string Id,
        [property: JsonPropertyName("key")] string Key,
        [property: JsonPropertyName("name")] string Name,
        [property: JsonPropertyName("image")] ChampionImage Image);

    private sealed record ChampionImage([property: JsonPropertyName("full")] string Full);
}

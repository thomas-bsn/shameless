using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Shameless.Companion.Core;

/// <summary>L'URL de l'API de l'Instance et le Code Companion saisi par le joueur, avec la Série reconnue pour ce Code.</summary>
public sealed record IdentifiantsCompanion(string UrlInstance, string Code, int? SeriesId = null)
{
    /// <summary>La Série reconnue, null si elle ne l'a pas encore été.</summary>
    public SerieConnectee? SerieConnectee() => SeriesId is { } id ? new SerieConnectee(UrlInstance.TrimEnd('/'), id) : null;
}

/// <summary>Une Série et son Instance : un identifiant de Série ne vaut que dans la base de son Instance.</summary>
public sealed record SerieConnectee(string UrlInstance, int SeriesId);

/// <summary>Où l'app garde ses identifiants : DPAPI sous Windows, mémoire dans les tests.</summary>
public interface IStockageIdentifiants
{
    IdentifiantsCompanion? Lire();
    void Ecrire(IdentifiantsCompanion identifiants);
    void Effacer();
}

/// <summary>La Série que l'API a reconnue pour le Code (GET /companion/{code}).</summary>
public sealed record SerieDuCompanion(
    int SeriesId,
    int Format,
    bool Fearless,
    int TeamAWins,
    int TeamBWins,
    IReadOnlyList<string> EquipeA,
    IReadOnlyList<string> EquipeB);

public abstract record Connexion
{
    private Connexion() { }

    /// <summary>Aucun Code saisi (ou Code effacé).</summary>
    public sealed record NonConnecte : Connexion;

    public sealed record SerieReconnue(SerieDuCompanion Serie) : Connexion;

    /// <summary>L'API ne connaît pas ce Code (inconnu, renouvelé, Série terminée) : s'il était stocké, il a été effacé.</summary>
    public sealed record CodeRefuse : Connexion;

    /// <summary>L'API n'a pas répondu correctement (réseau, erreur serveur) : le Code est gardé.</summary>
    public sealed record Injoignable(string Message) : Connexion;
}

public sealed record EtatCompanion(Connexion Connexion);

public sealed class ConnexionCompanion(IStockageIdentifiants stockage, HttpClient http)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <summary>L'API vient de reconnaître la Série du Code.</summary>
    public event Action? SerieReconnue;

    /// <summary>Efface le Code gardé pour une autre Instance : il ne vaut rien sur celle-ci.</summary>
    public void OublierLesAutresInstances(string urlInstance)
    {
        if (stockage.Lire() is { } gardes && gardes.UrlInstance.TrimEnd('/') != urlInstance.TrimEnd('/')) stockage.Effacer();
    }

    /// <summary>Au lancement, ou quand l'API a refusé le Code en cours de route : relit les identifiants stockés et reconnaît la Série.</summary>
    public async Task<EtatCompanion> DemarrerAsync(CancellationToken ct = default)
    {
        var identifiants = stockage.Lire();
        return identifiants is null
            ? new EtatCompanion(new Connexion.NonConnecte())
            : await SeConnecterAsync(identifiants.UrlInstance, identifiants.Code, ct);
    }

    public async Task<EtatCompanion> SeConnecterAsync(string urlInstance, string code, CancellationToken ct = default)
    {
        var url = $"{urlInstance.TrimEnd('/')}/companion/{Uri.EscapeDataString(code)}";
        try
        {
            using var reponse = await http.GetAsync(url, ct);
            if (reponse.StatusCode == HttpStatusCode.NotFound)
            {
                // Un nouveau code mal saisi n'efface pas celui qui marche.
                if (stockage.Lire()?.Code == code) stockage.Effacer();
                return new EtatCompanion(new Connexion.CodeRefuse());
            }
            reponse.EnsureSuccessStatusCode();
            var serie = await reponse.Content.ReadFromJsonAsync<SerieDuCompanion>(JsonOptions, ct);
            stockage.Ecrire(new IdentifiantsCompanion(urlInstance, code, serie!.SeriesId));
            SerieReconnue?.Invoke();
            return new EtatCompanion(new Connexion.SerieReconnue(serie));
        }
        catch (Exception e) when (e is HttpRequestException or JsonException or InvalidOperationException or UriFormatException
            || (e is TaskCanceledException && !ct.IsCancellationRequested))
        {
            return new EtatCompanion(new Connexion.Injoignable(e.Message));
        }
    }
}

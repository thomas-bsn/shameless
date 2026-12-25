using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Shameless.Companion.Core;

/// <summary>La personne connectée avec Discord sur cette Instance. <c>RefuseLeLien</c> : elle a dit « ce n'est pas moi », on ne lie plus.</summary>
public sealed record SessionDiscord(string UrlInstance, string Jeton, bool RefuseLeLien = false);

/// <summary>Où l'app garde la connexion Discord : DPAPI sous Windows, mémoire dans les tests.</summary>
public interface IStockageSession
{
    SessionDiscord? Lire();
    void Ecrire(SessionDiscord session);
    void Effacer();
}

/// <summary>Ce que l'API répond au Companion connecté (POST /companion/moi). Lien : Aucun, Lie, VientDEtreLie ou AConfirmer.</summary>
public sealed record CompteDuCompanion(string? Pseudo, string? Joueur, string Lien, string? Code);

/// <summary>
/// La connexion avec Discord (ADR 0028), une fois pour toutes : le navigateur s'ouvre, revient sur ce PC avec un billet, et
/// l'app l'échange contre un jeton. Ensuite, elle demande régulièrement au site la Série où la personne joue.
/// </summary>
public sealed partial class CompteDiscord(
    IStockageSession stockage, HttpClient http, IClientLol client, IJournal journal, TimeSpan? intervalle = null)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan DelaiDuNavigateur = TimeSpan.FromMinutes(5);

    private readonly TimeSpan _intervalle = intervalle ?? TimeSpan.FromSeconds(15);
    private readonly SemaphoreSlim _reveil = new(0, 1);
    private readonly SemaphoreSlim _unSeul = new(1, 1);
    private volatile bool _clientDetecte;
    private string? _dernierEchec;

    /// <summary>L'API vient de répondre. Levé hors du fil d'interface.</summary>
    public event Action<CompteDuCompanion>? Lu;

    /// <summary>L'API refuse le jeton : la personne doit se reconnecter.</summary>
    public event Action? Deconnecte;

    public bool Connecte => stockage.Lire() is not null;

    /// <summary>Le site vient de dire que la personne n'a aucune Série en cours. Faux tant qu'il n'a pas répondu.</summary>
    public bool SansSerie { get; private set; }

    public void Deconnecter()
    {
        stockage.Effacer();
        SansSerie = false;
    }

    /// <summary>À relier à <see cref="SurveillanceFinDeGame.ClientDetecteChange"/> : le compte LoL n'est lu que client ouvert.</summary>
    public void ClientDetecte(bool detecte)
    {
        _clientDetecte = detecte;
        Reveiller();
    }

    /// <summary>Oublie la connexion d'une autre Instance : son jeton n'y vaut rien.</summary>
    public void OublierLesAutresInstances(string urlInstance)
    {
        if (stockage.Lire() is { } session && session.UrlInstance != urlInstance.TrimEnd('/')) Deconnecter();
    }

    /// <summary>Ouvre le navigateur et attend son retour. False : refusé, trop long ou site injoignable. Annuler lève l'annulation.</summary>
    public async Task<bool> ConnecterAsync(string urlInstance, Action<string> ouvrirNavigateur, CancellationToken ct)
    {
        var url = urlInstance.TrimEnd('/');
        var (secret, etat) = (Aleatoire(), Aleatoire());
        var defi = Base64Url(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));
        using var delai = CancellationTokenSource.CreateLinkedTokenSource(ct);
        delai.CancelAfter(DelaiDuNavigateur);
        // Ce PC seulement, sur un port libre choisi par le système : aucun droit administrateur, aucun avertissement du pare-feu.
        using var ecoute = new TcpListener(IPAddress.Loopback, 0);
        try
        {
            ecoute.Start();
            var port = ((IPEndPoint)ecoute.LocalEndpoint).Port;
            ouvrirNavigateur($"{url}/auth/companion?port={port}&defi={defi}&etat={etat}");
            var billet = await AttendreLeBilletAsync(ecoute, etat, delai.Token);

            using var reponse = await http.PostAsJsonAsync($"{url}/companion/jeton", new { billet, secret }, delai.Token);
            reponse.EnsureSuccessStatusCode();
            var jeton = (await reponse.Content.ReadFromJsonAsync<JsonElement>(delai.Token)).GetProperty("jeton").GetString()!;
            stockage.Ecrire(new SessionDiscord(url, jeton));
            journal.Ecrire("Connecté avec Discord");
            Reveiller();
            return true;
        }
        catch (Exception e) when (!ct.IsCancellationRequested
            && e is HttpRequestException or SocketException or IOException or JsonException or KeyNotFoundException or InvalidOperationException or OperationCanceledException)
        {
            journal.Ecrire($"Connexion avec Discord impossible : {e.Message}");
            return false;
        }
    }

    /// <summary>Tourne jusqu'à l'annulation : demande la Série, puis attend l'intervalle ou un réveil.</summary>
    public async Task ExecuterAsync(CancellationToken ct)
    {
        try
        {
            while (!ct.IsCancellationRequested)
            {
                await LireAsync(confirmer: false, ct);
                await _reveil.WaitAsync(_intervalle, ct);
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
        }
    }

    /// <summary>« Oui, c'est moi » : lie ce Joueur, même s'il a déjà un autre Discord.</summary>
    public Task ConfirmerAsync(CancellationToken ct) => LireAsync(confirmer: true, ct);

    /// <summary>« Ce n'est pas moi » : le site retire le lien s'il vient d'être fait, et le Companion n'en propose plus.</summary>
    public async Task RefuserAsync(bool delier, CancellationToken ct)
    {
        await _unSeul.WaitAsync(ct);
        try
        {
            if (stockage.Lire() is not { } session) return;
            // Noté d'abord : même si le site ne répond pas, le Companion ne refera pas ce lien.
            stockage.Ecrire(session with { RefuseLeLien = true });
            if (!delier) return;
            using var requete = Requete(HttpMethod.Delete, session, "/companion/moi/lien");
            using var reponse = await http.SendAsync(requete, ct);
            reponse.EnsureSuccessStatusCode();
        }
        catch (Exception e) when (e is HttpRequestException || (e is TaskCanceledException && !ct.IsCancellationRequested))
        {
            journal.Ecrire($"Lien non retiré ({e.Message}) : à retirer sur le site, dans Paramètres.");
        }
        finally
        {
            _unSeul.Release();
        }
    }

    private async Task LireAsync(bool confirmer, CancellationToken ct)
    {
        await _unSeul.WaitAsync(ct);
        try
        {
            if (stockage.Lire() is not { } session) return;
            var puuid = _clientDetecte ? await LirePuuidAsync(ct) : null;
            using var requete = Requete(HttpMethod.Post, session, "/companion/moi");
            requete.Content = JsonContent.Create(new { puuid, lier = confirmer ? true : session.RefuseLeLien ? false : (bool?)null });
            using var reponse = await http.SendAsync(requete, ct);
            if (reponse.StatusCode == HttpStatusCode.Unauthorized)
            {
                Deconnecter();
                journal.Ecrire("Le site demande de se reconnecter avec Discord");
                Deconnecte?.Invoke();
                return;
            }
            reponse.EnsureSuccessStatusCode();
            _dernierEchec = null;
            if (await reponse.Content.ReadFromJsonAsync<CompteDuCompanion>(JsonOptions, ct) is not { } compte) return;
            SansSerie = compte.Code is null;
            Lu?.Invoke(compte);
        }
        catch (Exception e) when (e is HttpRequestException or JsonException or InvalidOperationException
            || (e is TaskCanceledException && !ct.IsCancellationRequested))
        {
            SansSerie = false;
            if (e.Message == _dernierEchec) return;
            _dernierEchec = e.Message;
            journal.Ecrire($"Recherche de la série : le site ne répond pas ({e.Message}), nouvel essai bientôt.");
        }
        finally
        {
            _unSeul.Release();
        }
    }

    private async Task<string?> LirePuuidAsync(CancellationToken ct)
    {
        try { return await client.LirePuuidAsync(ct); }
        catch (Exception e) when (e is HttpRequestException || (e is TaskCanceledException && !ct.IsCancellationRequested)) { return null; }
    }

    private void Reveiller()
    {
        try { _reveil.Release(); } catch (SemaphoreFullException) { }
    }

    private static HttpRequestMessage Requete(HttpMethod methode, SessionDiscord session, string chemin) =>
        new(methode, session.UrlInstance + chemin) { Headers = { Authorization = new AuthenticationHeaderValue("Bearer", session.Jeton) } };

    /// <summary>Le navigateur revient sur <c>/?etat=…&amp;billet=…</c>. Toute autre visite (favicon, préchargement) reçoit un 404 et n'arrête pas l'attente.</summary>
    private static async Task<string> AttendreLeBilletAsync(TcpListener ecoute, string etat, CancellationToken ct)
    {
        while (true)
        {
            using var visiteur = await ecoute.AcceptTcpClientAsync(ct);
            // Un navigateur ouvre parfois une connexion d'avance, muette : elle ne doit pas bloquer la vraie.
            using var patience = CancellationTokenSource.CreateLinkedTokenSource(ct);
            patience.CancelAfter(TimeSpan.FromSeconds(3));
            try
            {
                await using var flux = visiteur.GetStream();
                using var lecteur = new StreamReader(flux, Encoding.ASCII, leaveOpen: true);
                var retour = Retour().Match(await lecteur.ReadLineAsync(patience.Token) ?? "");
                while (await lecteur.ReadLineAsync(patience.Token) is { Length: > 0 }) { }
                var bon = retour.Success && retour.Groups["etat"].Value == etat;
                var page = bon ? PageDeRetour : "";
                await flux.WriteAsync(Encoding.UTF8.GetBytes(
                    $"HTTP/1.1 {(bon ? "200 OK" : "404 Not Found")}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {Encoding.UTF8.GetByteCount(page)}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{page}"), patience.Token);
                if (bon) return Uri.UnescapeDataString(retour.Groups["billet"].Value);
            }
            catch (Exception e) when (!ct.IsCancellationRequested && e is IOException or OperationCanceledException)
            {
            }
        }
    }

    private static string Aleatoire() => Base64Url(RandomNumberGenerator.GetBytes(32));
    private static string Base64Url(byte[] octets) => Convert.ToBase64String(octets).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    [GeneratedRegex(@"^GET /\?etat=(?<etat>[^&\s]+)&billet=(?<billet>[^&\s]+) HTTP/")]
    private static partial Regex Retour();

    private const string PageDeRetour = """
        <!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Shameless Companion</title>
        <script>history.replaceState(0, "", "/")</script>
        <style>body{margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#08080a;color:#fff;font:18px system-ui}h1{margin:0;font-size:56px}p{color:#a6a6b0}</style>
        <h1>C'est bon</h1><p>Retourne dans le Companion, tu peux fermer cet onglet.</p></html>
        """;
}

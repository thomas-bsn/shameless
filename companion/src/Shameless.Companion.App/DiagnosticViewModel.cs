using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using Avalonia.Threading;

namespace Shameless.Companion.App;

/// <summary>Un Fichier de Rapport du disque : « 24/12 21:04 », son nom, son chemin.</summary>
public sealed record FichierDeGame(string Date, string Nom, string Chemin);

/// <summary>Le panneau du boulon : la console (les lignes du journal depuis le lancement) et les Fichiers de Rapport.</summary>
public sealed class DiagnosticViewModel : INotifyPropertyChanged
{
    private const int LignesGardees = 300;
    private const int FichiersMontres = 3;

    private readonly Queue<string> _lignes = new();
    private readonly JournalFichier _journal;
    private readonly HttpClient _http;
    private readonly IReadOnlyList<string> _dossiers;
    private readonly Action<string> _reveler;

    internal DiagnosticViewModel(JournalFichier journal, HttpClient http, IReadOnlyList<string> dossiers, Action<string> reveler)
    {
        _journal = journal;
        _http = http;
        _dossiers = dossiers;
        _reveler = reveler;
        journal.LigneEcrite += ligne =>
        {
            var datee = $"{DateTime.Now:HH:mm:ss}  {ligne}";
            Dispatcher.UIThread.Post(() => Ajouter(datee));
        };
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    public string Console => string.Join(Environment.NewLine, _lignes);
    public IReadOnlyList<FichierDeGame> Fichiers { get; private set; } = [];
    public bool SansFichier => Fichiers.Count == 0;

    public void Reveler(FichierDeGame fichier) => _reveler(fichier.Chemin);

    public void ActualiserFichiers()
    {
        try
        {
            Fichiers = _dossiers.Where(Directory.Exists)
                .SelectMany(d => new DirectoryInfo(d).EnumerateFiles("rapport-*.json"))
                .OrderByDescending(f => f.LastWriteTime).Take(FichiersMontres)
                .Select(f => new FichierDeGame(f.LastWriteTime.ToString("dd/MM HH:mm"), f.Name, f.FullName)).ToList();
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            _journal.Ecrire($"Fichiers des games illisibles : {e.Message}");
        }
        Notifier(nameof(Fichiers));
        Notifier(nameof(SansFichier));
    }

    public async Task TesterAsync(string urlInstance)
    {
        var chrono = Stopwatch.StartNew();
        try
        {
            using var reponse = await _http.GetAsync($"{urlInstance.TrimEnd('/')}/health");
            _journal.Ecrire(reponse.IsSuccessStatusCode
                ? $"Test : le site répond en {chrono.ElapsedMilliseconds} ms"
                : $"Test : le site répond {(int)reponse.StatusCode}");
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or UriFormatException or InvalidOperationException)
        {
            _journal.Ecrire($"Test : le site ne répond pas ({e.Message})");
        }
    }

    private void Ajouter(string ligne)
    {
        _lignes.Enqueue(ligne);
        if (_lignes.Count > LignesGardees) _lignes.Dequeue();
        Notifier(nameof(Console));
    }

    private void Notifier([CallerMemberName] string? nom = null) => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nom));
}

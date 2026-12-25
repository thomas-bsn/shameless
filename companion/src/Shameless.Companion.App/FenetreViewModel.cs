using System.ComponentModel;
using System.Runtime.CompilerServices;
using Avalonia.Media.Imaging;
using Avalonia.Threading;
using Shameless.Companion.Core;

namespace Shameless.Companion.App;

/// <summary>
/// L'état de la fenêtre, en un titre et une phrase : ce que le joueur doit faire, ou ce que le Companion fait. Colle la
/// bibliothèque à la fenêtre ; tout se lit et s'écrit sur le fil d'interface.
/// </summary>
public sealed class FenetreViewModel : INotifyPropertyChanged
{
    private const double LargeurFenetre = 680;

    private sealed record Ecran(string Titre, string Detail, string Champion, int Avancement, string Point = "", bool Pouls = false);

    private readonly Dictionary<string, Bitmap> _illustrations = [];

    private readonly ConnexionCompanion _connexion;
    private readonly IStockageIdentifiants _stockage;
    private readonly IJournal _journal;
    private SerieDuCompanion? _serie;
    private string? _erreur;
    private bool _clientDetecte;
    private bool _enGame;
    private bool _envoiEnCours;
    private bool _vientDEnvoyer;
    private bool _changement;
    private bool _occupe;
    private bool _diagnosticOuvert;
    private string _code = "";

    public FenetreViewModel(ConnexionCompanion connexion, IStockageIdentifiants stockage, SurveillanceFinDeGame surveillance,
        EnvoiViewModel envoi, DiagnosticViewModel diagnostic, IJournal journal)
    {
        _connexion = connexion;
        _stockage = stockage;
        _journal = journal;
        Envoi = envoi;
        Diagnostic = diagnostic;
        // Les événements arrivent d'un fil d'arrière-plan : la fenêtre ne se met à jour que depuis le fil d'interface.
        surveillance.ClientDetecteChange += detecte => Changer(() => _clientDetecte = detecte);
        surveillance.EnGameChange += enGame => Changer(() =>
        {
            _enGame = enGame;
            if (enGame) _vientDEnvoyer = false;
        });
        surveillance.RapportConstruit += _ => Changer(() => _envoiEnCours = true);
        envoi.ResultatAffiche += resultat =>
        {
            Changer(() =>
            {
                _envoiEnCours = false;
                _vientDEnvoyer = !resultat.ProcedureManuelle;
                Diagnostic.ActualiserFichiers();
            });
            // Le score a changé, ou la Série est finie : son Code ne vaut alors plus rien.
            if (!resultat.ProcedureManuelle) ReverifierCode();
        };
        envoi.PropertyChanged += (_, _) => Notifier();
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    public EnvoiViewModel Envoi { get; }
    public DiagnosticViewModel Diagnostic { get; }

    /// <summary>L'illustration de l'état ; null tant qu'elle n'est pas chargée, ou sans réseau.</summary>
    public Bitmap? Illustration => _illustrations.GetValueOrDefault(Etat.Champion);

    public bool UrlModifiable => InstanceOfficielle.Modifiable;
    public string UrlInstance { get; set; } = InstanceOfficielle.Url;

    public string Code
    {
        get => _code;
        set
        {
            _code = value ?? "";
            Notifier();
        }
    }

    public bool ClientDetecte => _clientDetecte;
    public bool DiagnosticOuvert => _diagnosticOuvert;
    public bool EchecVisible => Envoi.EchecVisible && !_changement;
    public bool FormulaireVisible => _changement || (_serie is null && !EchecVisible);
    public bool PeutChanger => !FormulaireVisible && !EchecVisible;
    public bool PeutGarder => _changement && _serie is not null;
    public bool ScoreVisible => _serie is not null && !_changement;
    /// <summary>Sans Code, l'API répondrait 404 et le Code déjà gardé serait effacé.</summary>
    public bool PeutEnregistrer => !_occupe && !string.IsNullOrWhiteSpace(_code);

    public string Score => _serie is { } s ? $"{s.TeamAWins}-{s.TeamBWins}" : "";
    private string Format => _serie is { } s ? $"BO{s.Format}{(s.Fearless ? " Fearless" : "")}" : "";

    public string Titre => Etat.Titre;
    public string Detail => Etat.Detail;
    public double Jauge => LargeurFenetre * Etat.Avancement / 100;
    public bool PointVert => Etat.Point == "vert";
    public bool PointOr => Etat.Point == "or";
    public bool PointRouge => Etat.Point == "rouge";
    public bool Pouls => Etat.Pouls;

    private Ecran Etat => this switch
    {
        { _occupe: true, FormulaireVisible: true } => new("Vérification…", "Le site cherche ta série.", "Veigar_8", 10, "or", true),
        { _changement: true } => new("Nouveau code", _erreur ?? "Il remplace celui de la série en cours.", "Veigar_8", 0),
        { EchecVisible: true } => new("Pas envoyé", $"Rien n'est perdu, la game est dans un fichier. Donne-le à un admin{Admins}.", "Amumu_5", 85, "rouge"),
        { _serie: null, _vientDEnvoyer: true, _erreur: null } => new("Série finie", "Tu en refais une ? Entre son code.", "Veigar_8", 100),
        { _serie: null } => new("Entre ton code", _erreur ?? "Il est sur la page de la série, bouton Copier.", "Veigar_8", 0),
        { _envoiEnCours: true } => new("Envoi…", "La game est finie, les stats partent vers le site.", "Sona_6", 85, "or", true),
        { _enGame: true } => new("En game", "Laisse le Companion ouvert jusqu'à l'écran des stats.", "Ezreal_9", 65, "vert", true),
        { _clientDetecte: false } => new("Lance LoL", "La série est reconnue. Ouvre le client, je m'occupe du reste.", "Blitzcrank_11", 25, "or"),
        { _vientDEnvoyer: true } => new("Envoyé", "Les stats sont sur le site. Prêt pour la suivante.", "Ahri_7", 100, "vert"),
        _ => new("Prêt", "Lance la game normalement.", "Blitzcrank_11", 45, "vert"),
    };

    private string Admins =>
        string.Join(", ", new[] { Envoi.LigneSuperadministrateur, Envoi.LigneAdministrateur }.Where(l => l.Length > 0)) is { Length: > 0 } noms ? $" : {noms}" : "";

    public async Task DemarrerAsync()
    {
        if (!UrlModifiable) _connexion.OublierLesAutresInstances(UrlInstance);
        if (_stockage.Lire() is { } identifiants)
        {
            UrlInstance = identifiants.UrlInstance;
            Code = identifiants.Code;
        }
        await Executer(() => _connexion.DemarrerAsync());
    }

    /// <summary>Le Code stocké vaut-il encore ? Refusé par l'API en cours de route, il est effacé et la fenêtre redemande un code.</summary>
    public void ReverifierCode() => Dispatcher.UIThread.Post(() =>
    {
        // Une connexion en cours décide déjà du Code : la revérifier en même temps pourrait effacer le nouveau.
        if (!_occupe && _stockage.Lire() is not null) _ = Executer(() => _connexion.DemarrerAsync());
    });

    public Task ConnecterAsync() =>
        PeutEnregistrer ? Executer(() => _connexion.SeConnecterAsync(UrlInstance.Trim(), Code.Trim()), saisi: true) : Task.CompletedTask;

    public void ChangerDeCode()
    {
        _changement = true;
        _erreur = null;
        Code = "";
    }

    public void GarderLeCode()
    {
        _changement = false;
        _erreur = null;
        Notifier();
    }

    public void BasculerDiagnostic()
    {
        _diagnosticOuvert = !_diagnosticOuvert;
        if (_diagnosticOuvert) Diagnostic.ActualiserFichiers();
        Notifier();
    }

    /// <summary>Les illustrations officielles de Riot (Data Dragon) ; sans réseau, leur cadre reste uni.</summary>
    public async Task ChargerIllustrationsAsync(HttpClient http)
    {
        try
        {
            foreach (var champion in new[] { Etat.Champion, "Veigar_8", "Blitzcrank_11", "Ezreal_9", "Sona_6", "Ahri_7", "Amumu_5" }.Distinct())
            {
                var octets = await http.GetByteArrayAsync($"https://ddragon.leagueoflegends.com/cdn/img/champion/centered/{champion}.jpg");
                _illustrations[champion] = Bitmap.DecodeToWidth(new MemoryStream(octets), 760);
                Notifier();
            }
        }
        catch (Exception e)
        {
            _journal.Ecrire($"Illustrations non chargées : {e.Message}");
        }
    }

    /// <param name="saisi">Un code que le joueur vient d'entrer ; sinon le Code stocké, revérifié sans toucher à la saisie.</param>
    private async Task Executer(Func<Task<EtatCompanion>> action, bool saisi = false)
    {
        _occupe = true;
        Notifier();
        try
        {
            Afficher((await action()).Connexion, saisi);
        }
        finally
        {
            _occupe = false;
            Notifier();
        }
    }

    private void Afficher(Connexion connexion, bool saisi)
    {
        switch (connexion)
        {
            case Connexion.SerieReconnue reconnue:
                var nouvelle = _serie?.SeriesId != reconnue.Serie.SeriesId;
                _serie = reconnue.Serie;
                if (nouvelle) _journal.Ecrire($"Code accepté : série {_serie.SeriesId}, {Format}, {Score}");
                if (nouvelle && saisi) _vientDEnvoyer = false;
                if (saisi) _changement = false;
                if (!_changement) _erreur = null;
                break;
            case Connexion.CodeRefuse:
                _journal.Ecrire("Code refusé par le site");
                // L'ancien code vaut toujours : seul celui qui vient d'être saisi est refusé.
                if (saisi && _stockage.Lire() is not null)
                {
                    _erreur = "Ce code est refusé. L'ancien est toujours gardé.";
                    break;
                }
                _serie = null;
                _erreur = _vientDEnvoyer
                    ? null
                    : "Ce code ne marche pas : il a changé, ou la série est finie.";
                if (saisi || !_changement) _code = "";
                _changement = false;
                break;
            case Connexion.Injoignable injoignable:
                _journal.Ecrire($"Site injoignable : {injoignable.Message}");
                if (saisi || _serie is null) _erreur = "Le site ne répond pas. Réessaie dans un instant.";
                break;
        }
    }

    private void Changer(Action changement) => Dispatcher.UIThread.Post(() =>
    {
        changement();
        Notifier();
    });

    /// <summary>Tout l'écran découle du même état : un nom vide dit à Avalonia de tout relire.</summary>
    private void Notifier() => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(""));
}

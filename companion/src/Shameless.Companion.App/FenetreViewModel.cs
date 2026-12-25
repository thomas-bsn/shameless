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
    private readonly CompteDiscord _compte;
    private readonly CancellationToken _arret;
    private SerieDuCompanion? _serie;
    private string? _erreur;
    private bool _clientDetecte;
    private bool _enGame;
    private bool _envoiEnCours;
    private bool _vientDEnvoyer;
    private bool _occupe;
    private bool _connecte;
    private CompteDuCompanion? _lu;
    /// <summary>Le prénom du Joueur lié à l'instant, tant que la personne n'a pas répondu.</summary>
    private string? _lienFait;
    /// <summary>Non null pendant que la personne se connecte dans son navigateur.</summary>
    private CancellationTokenSource? _navigateur;
    private bool _diagnosticOuvert;

    public FenetreViewModel(ConnexionCompanion connexion, IStockageIdentifiants stockage, SurveillanceFinDeGame surveillance,
        EnvoiViewModel envoi, DiagnosticViewModel diagnostic, IJournal journal, CompteDiscord compte, CancellationToken arret)
    {
        _connexion = connexion;
        _stockage = stockage;
        _journal = journal;
        _compte = compte;
        _arret = arret;
        Envoi = envoi;
        Diagnostic = diagnostic;
        // Les événements arrivent d'un fil d'arrière-plan : la fenêtre ne se met à jour que depuis le fil d'interface.
        surveillance.ClientDetecteChange += detecte => Changer(() => _clientDetecte = detecte);
        surveillance.EnGameChange += enGame => Changer(() =>
        {
            _enGame = enGame;
            if (enGame) _vientDEnvoyer = false;
        });
        surveillance.RapportConstruit += _ => Changer(() => _envoiEnCours = _serie is not null);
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
        compte.Lu += lu => Changer(() => Adopter(lu));
        // La Série en cours continue avec son Code : la reconnexion n'est demandée qu'après elle.
        compte.Deconnecte += () => Changer(() => (_connecte, _lu, _lienFait) = (false, null, null));
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    public EnvoiViewModel Envoi { get; }
    public DiagnosticViewModel Diagnostic { get; }

    /// <summary>L'illustration de l'état ; null tant qu'elle n'est pas chargée, ou sans réseau.</summary>
    public Bitmap? Illustration => _illustrations.GetValueOrDefault(Etat.Champion);

    public string UrlInstance { get; set; } = InstanceOfficielle.Url;

    public bool ClientDetecte => _clientDetecte;
    public bool DiagnosticOuvert => _diagnosticOuvert;
    public bool EchecVisible => Envoi.EchecVisible;
    public bool ConnexionVisible => !_connecte && _serie is null && _navigateur is null && !EchecVisible;
    public bool UrlVisible => InstanceOfficielle.Modifiable && ConnexionVisible;
    public bool NavigateurVisible => _navigateur is not null && !EchecVisible;
    /// <summary>Une question sur le lien attend : jamais pendant une game, un envoi ou un échec.</summary>
    private bool PeutQuestionner => _connecte && !EchecVisible && !_enGame && !_envoiEnCours;
    public bool LienVisible => PeutQuestionner && _lienFait is not null;
    public bool ConfirmationVisible => PeutQuestionner && !LienVisible && _lu?.Lien == "AConfirmer";
    public bool PeutSeDeconnecter => _connecte;
    public bool ScoreVisible => _serie is not null && !LienVisible && !ConfirmationVisible;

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
        { EchecVisible: true } => new("Pas envoyé", $"Rien n'est perdu, la game est dans un fichier. Donne-le à un admin{Admins}.", "Amumu_5", 85, "rouge"),
        { NavigateurVisible: true } => new("Regarde ton navigateur", "Discord te demande ton accord.", "Veigar_8", 10, "or", true),
        { ConnexionVisible: true } => new("Connecte-toi", _erreur ?? "Une seule fois. Après, tu lances juste LoL.", "Veigar_8", 0),
        { LienVisible: true } => new($"Relié à {_lienFait}", "Ton compte LoL est celui de cette fiche.", "Ahri_7", 35, "vert"),
        { ConfirmationVisible: true } => new($"Tu es {_lu!.Joueur} ?", "Sa fiche est déjà reliée à un autre Discord.", "Veigar_8", 30, "or"),
        { _serie: null, _vientDEnvoyer: true } => new("Série finie", "Vous en refaites une ? Je la trouverai tout seul.", "Ahri_7", 100, "vert"),
        { _serie: null, _clientDetecte: false } => new(Salut, "Lance LoL, je m'occupe du reste.", "Blitzcrank_11", 25, "or"),
        { _serie: null, _lu.Lien: "Aucun" } => new("J'attends ta série", "Je la trouve dès que ton compte LoL est sur une fiche du site.", "Blitzcrank_11", 35, "or", true),
        { _serie: null } => new("J'attends ta série", "Dès qu'elle est lancée sur le site, je la trouve.", "Blitzcrank_11", 35, "or", true),
        { _envoiEnCours: true } => new("Envoi…", "La game est finie, les stats partent vers le site.", "Sona_6", 85, "or", true),
        { _enGame: true } => new("En game", "Laisse le Companion ouvert jusqu'à l'écran des stats.", "Ezreal_9", 65, "vert", true),
        { _clientDetecte: false } => new("Lance LoL", "La série est reconnue. Ouvre le client, je m'occupe du reste.", "Blitzcrank_11", 25, "or"),
        { _vientDEnvoyer: true } => new("Envoyé", "Les stats sont sur le site. Prêt pour la suivante.", "Ahri_7", 100, "vert"),
        _ => new("Prêt", "Lance la game normalement.", "Blitzcrank_11", 45, "vert"),
    };

    private string Salut => (_lu?.Joueur ?? _lu?.Pseudo) is { } nom ? $"Salut {nom}" : "Salut";

    private string Admins =>
        string.Join(", ", new[] { Envoi.LigneSuperadministrateur, Envoi.LigneAdministrateur }.Where(l => l.Length > 0)) is { Length: > 0 } noms ? $" : {noms}" : "";

    public async Task DemarrerAsync()
    {
        if (!InstanceOfficielle.Modifiable)
        {
            _connexion.OublierLesAutresInstances(UrlInstance);
            _compte.OublierLesAutresInstances(UrlInstance);
        }
        _connecte = _compte.Connecte;
        // Discord est obligatoire : le Code saisi dans une ancienne version ne suffit plus.
        if (!_connecte) _stockage.Effacer();
        await Executer(() => _connexion.DemarrerAsync());
    }

    public async Task ConnecterAsync()
    {
        if (_navigateur is not null) return;
        using var annulation = CancellationTokenSource.CreateLinkedTokenSource(_arret);
        _navigateur = annulation;
        _erreur = null;
        Notifier();
        try
        {
            _connecte = await _compte.ConnecterAsync(UrlInstance.Trim(), OuvreurFichier.OuvrirPage, annulation.Token);
            if (!_connecte) _erreur = "Ça n'a pas marché. Réessaie dans un instant.";
        }
        catch (OperationCanceledException)
        {
            // « Annuler » : retour à l'écran de connexion.
        }
        finally
        {
            _navigateur = null;
            Notifier();
        }
    }

    public void AnnulerConnexion() => _navigateur?.Cancel();

    public void SeDeconnecter()
    {
        _compte.Deconnecter();
        _stockage.Effacer();
        (_connecte, _lu, _lienFait, _serie, _vientDEnvoyer) = (false, null, null, null, false);
        Notifier();
    }

    /// <summary>« C'est bon » : le lien fait par le Companion est le bon.</summary>
    public void GarderLeLien()
    {
        _lienFait = null;
        Notifier();
    }

    /// <summary>« Oui, c'est moi ».</summary>
    public Task ConfirmerLienAsync() => _compte.ConfirmerAsync(_arret);

    /// <summary>« Ce n'est pas moi », ou « Non » : le lien fait à l'instant est retiré, et plus rien n'est proposé.</summary>
    public Task RefuserLienAsync()
    {
        var delier = _lienFait is not null;
        _lienFait = null;
        if (_lu is not null) _lu = _lu with { Lien = "Aucun", Joueur = null };
        Notifier();
        return _compte.RefuserAsync(delier, _arret);
    }

    /// <summary>Le site vient de répondre : la Série où la personne joue devient celle du Companion.</summary>
    private void Adopter(CompteDuCompanion lu)
    {
        if (!_connecte) return;
        _lu = lu;
        if (lu.Lien == "VientDEtreLie") _lienFait = lu.Joueur;
        // En pleine game, ou pendant son envoi, la Série ne change pas : le Rapport doit partir vers celle où elle a commencé.
        if (lu.Code is not { } code || _occupe || (_serie is not null && (_enGame || _envoiEnCours || _stockage.Lire()?.Code == code))) return;
        _ = Executer(() => _connexion.SeConnecterAsync(UrlInstance.Trim(), code));
    }

    /// <summary>Le Code stocké vaut-il encore ? Refusé par l'API en cours de route, il est effacé et l'app attend la Série suivante.</summary>
    public void ReverifierCode() => Dispatcher.UIThread.Post(() =>
    {
        // Une vérification en cours décide déjà du Code : une seconde en même temps pourrait effacer le nouveau.
        if (!_occupe && _stockage.Lire() is not null) _ = Executer(() => _connexion.DemarrerAsync());
    });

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

    private async Task Executer(Func<Task<EtatCompanion>> action)
    {
        _occupe = true;
        try
        {
            Afficher((await action()).Connexion);
        }
        finally
        {
            _occupe = false;
            Notifier();
        }
    }

    private void Afficher(Connexion connexion)
    {
        switch (connexion)
        {
            case Connexion.SerieReconnue reconnue:
                var nouvelle = _serie?.SeriesId != reconnue.Serie.SeriesId;
                _serie = reconnue.Serie;
                if (nouvelle)
                {
                    _vientDEnvoyer = false;
                    _journal.Ecrire($"Série trouvée : {_serie.SeriesId}, {Format}, {Score}");
                }
                break;
            case Connexion.CodeRefuse:
                _journal.Ecrire("La série est finie");
                _serie = null;
                break;
            case Connexion.Injoignable injoignable:
                _journal.Ecrire($"Site injoignable : {injoignable.Message}");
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

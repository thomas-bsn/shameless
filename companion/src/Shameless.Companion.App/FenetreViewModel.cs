using System.ComponentModel;
using System.Runtime.CompilerServices;
using Avalonia.Threading;
using Shameless.Companion.Core;

namespace Shameless.Companion.App;

/// <summary>Colle la bibliothèque (ConnexionCompanion) à la fenêtre : de la présentation, pas de logique.</summary>
public sealed class FenetreViewModel : INotifyPropertyChanged
{
    private const string AucuneSerie = "Aucune série : entre son code";

    private readonly ConnexionCompanion _connexion;
    private readonly IStockageIdentifiants _stockage;
    private string _urlInstance = InstanceOfficielle.Url;
    private string _code = "";
    private string _etatConnexion = AucuneSerie;
    private bool _serieReconnue;
    private bool _clientDetecte;
    private string _etatClientLol = LibelleClientLol(false);
    private string _serie = "";
    private bool _occupe;

    public FenetreViewModel(ConnexionCompanion connexion, IStockageIdentifiants stockage, SurveillanceFinDeGame surveillance)
    {
        _connexion = connexion;
        _stockage = stockage;
        // L'événement arrive d'un fil d'arrière-plan : la fenêtre ne se met à jour que depuis le fil d'interface.
        surveillance.ClientDetecteChange += detecte =>
            Dispatcher.UIThread.Post(() =>
            {
                EtatClientLol = LibelleClientLol(detecte);
                ClientDetecte = detecte;
            });
    }

    private static string LibelleClientLol(bool detecte) =>
        detecte ? "Client LoL détecté" : "Client LoL non détecté";

    public event PropertyChangedEventHandler? PropertyChanged;

    public string UrlInstance { get => _urlInstance; set => Changer(ref _urlInstance, value); }
    public bool UrlModifiable => InstanceOfficielle.Modifiable;

    public string Code
    {
        get => _code;
        set
        {
            Changer(ref _code, value);
            Notifier(nameof(PeutEnregistrer));
        }
    }

    /// <summary>Sans Code, l'API répondrait 404 et le Code déjà gardé serait effacé.</summary>
    public bool PeutEnregistrer => !Occupe && !string.IsNullOrWhiteSpace(Code);
    public bool SerieReconnue { get => _serieReconnue; private set => Changer(ref _serieReconnue, value); }
    public bool ClientDetecte { get => _clientDetecte; private set => Changer(ref _clientDetecte, value); }
    public string EtatConnexion { get => _etatConnexion; private set => Changer(ref _etatConnexion, value); }
    public string EtatClientLol { get => _etatClientLol; private set => Changer(ref _etatClientLol, value); }
    public string Serie { get => _serie; private set => Changer(ref _serie, value); }
    public bool Occupe
    {
        get => _occupe;
        private set
        {
            Changer(ref _occupe, value);
            Notifier(nameof(PeutEnregistrer));
        }
    }

    public async Task DemarrerAsync()
    {
        if (!UrlModifiable) _connexion.OublierLesAutresInstances(UrlInstance);
        var identifiants = _stockage.Lire();
        if (identifiants is not null)
        {
            UrlInstance = identifiants.UrlInstance;
            Code = identifiants.Code;
        }
        await Executer(() => _connexion.DemarrerAsync());
    }

    /// <summary>L'API a refusé le Code en cours de route : on le revérifie, ce qui l'efface et l'indique s'il est mort.</summary>
    public void ReverifierCode() => Dispatcher.UIThread.Post(() =>
    {
        // Une connexion en cours décide déjà du Code : la revérifier en même temps pourrait effacer le nouveau.
        if (!Occupe && _stockage.Lire() is not null) _ = Executer(() => _connexion.DemarrerAsync());
    });

    public Task ConnecterAsync() =>
        Executer(() => _connexion.SeConnecterAsync(UrlInstance.Trim(), Code.Trim()));

    private async Task Executer(Func<Task<EtatCompanion>> action)
    {
        Occupe = true;
        try
        {
            Afficher(await action());
        }
        finally
        {
            Occupe = false;
        }
    }

    private void Afficher(EtatCompanion etat)
    {
        SerieReconnue = etat.Connexion is Connexion.SerieReconnue;
        switch (etat.Connexion)
        {
            case Connexion.SerieReconnue reconnue:
                var s = reconnue.Serie;
                EtatConnexion = $"Série reconnue : BO{s.Format}{(s.Fearless ? " Fearless" : "")}, {s.TeamAWins}-{s.TeamBWins}";
                Serie = $"{string.Join(", ", s.EquipeA)}\ncontre {string.Join(", ", s.EquipeB)}";
                break;
            case Connexion.CodeRefuse:
                Code = "";
                EtatConnexion = "Code refusé : il a changé ou la série est finie. Recopie celui du site.";
                Serie = "";
                break;
            case Connexion.Injoignable injoignable:
                EtatConnexion = $"Le site ne répond pas, réessaie. ({injoignable.Message})";
                Serie = "";
                break;
            default:
                EtatConnexion = AucuneSerie;
                Serie = "";
                break;
        }
    }

    private void Changer<T>(ref T champ, T valeur, [CallerMemberName] string? nom = null)
    {
        if (EqualityComparer<T>.Default.Equals(champ, valeur)) return;
        champ = valeur;
        Notifier(nom);
    }

    private void Notifier(string? nom) => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nom));
}

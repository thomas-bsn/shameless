using Avalonia.Controls;
using Avalonia.Interactivity;
using Avalonia.Threading;

namespace Shameless.Companion.App;

public sealed partial class MainWindow : Window
{
    public MainWindow()
    {
        InitializeComponent();
        // La console suit la dernière ligne.
        Console.SizeChanged += (_, _) => Dispatcher.UIThread.Post(Defilement.ScrollToEnd);
    }

    private FenetreViewModel? Modele => DataContext as FenetreViewModel;

    private async void OnConnecter(object? sender, RoutedEventArgs e)
    {
        if (Modele is { } modele) await modele.ConnecterAsync();
    }

    private void OnAnnuler(object? sender, RoutedEventArgs e) => Modele?.AnnulerConnexion();
    private void OnDeconnecter(object? sender, RoutedEventArgs e) => Modele?.SeDeconnecter();
    private void OnGarderLien(object? sender, RoutedEventArgs e) => Modele?.GarderLeLien();

    private async void OnConfirmerLien(object? sender, RoutedEventArgs e)
    {
        if (Modele is { } modele) await modele.ConfirmerLienAsync();
    }

    private async void OnRefuserLien(object? sender, RoutedEventArgs e)
    {
        if (Modele is { } modele) await modele.RefuserLienAsync();
    }

    private void OnDiagnostic(object? sender, RoutedEventArgs e) => Modele?.BasculerDiagnostic();
    private void OnOuvrirFichier(object? sender, RoutedEventArgs e) => Modele?.Envoi.OuvrirFichier();
    private void OnCompris(object? sender, RoutedEventArgs e) => Modele?.Envoi.MasquerEchec();

    private async void OnReessayer(object? sender, RoutedEventArgs e)
    {
        if (Modele is { } modele) await modele.Envoi.ReessayerAsync();
    }

    private async void OnTester(object? sender, RoutedEventArgs e)
    {
        if (Modele is { } modele) await modele.Diagnostic.TesterAsync(modele.UrlInstance);
    }

    private async void OnCopier(object? sender, RoutedEventArgs e)
    {
        if (Modele is { } modele && Clipboard is { } pressePapiers) await pressePapiers.SetTextAsync(modele.Diagnostic.Console);
    }

    private void OnVoirFichier(object? sender, RoutedEventArgs e)
    {
        if ((sender as Control)?.DataContext is FichierDeGame fichier) Modele?.Diagnostic.Reveler(fichier);
    }
}

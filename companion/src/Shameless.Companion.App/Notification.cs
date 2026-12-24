using Avalonia;
using Avalonia.Controls;
using Avalonia.Media;
using Avalonia.Threading;

namespace Shameless.Companion.App;

/// <summary>
/// Le résultat d'un envoi, en bas à droite de l'écran sans prendre le focus : la fenêtre est le plus souvent masquée.
/// Avalonia n'expose pas les notifications de Windows : c'est une petite fenêtre. Un clic ouvre le Companion.
/// </summary>
internal static class Notification
{
    private const int Marge = 16;
    private static Window? _courante;
    private static bool _echecAffiche;

    public static void Montrer(string message, bool echec, Action ouvrir)
    {
        // Un succès ne chasse pas un échec que le joueur n'a pas encore lu.
        if (_echecAffiche && !echec) return;
        _courante?.Close();
        var fenetre = new Window
        {
            Title = "Shameless Companion",
            Width = 340,
            SizeToContent = SizeToContent.Height,
            CanResize = false,
            SystemDecorations = SystemDecorations.None,
            ShowInTaskbar = false,
            ShowActivated = false,
            Topmost = true,
            Background = Brush.Parse("#18181b"),
            Foreground = Brush.Parse("#fafafa"),
            Content = new Border
            {
                BorderBrush = Brush.Parse(echec ? "#fbbf24" : "#3f3f46"),
                BorderThickness = new Thickness(1),
                Padding = new Thickness(Marge),
                Child = new TextBlock
                {
                    Text = echec ? $"{message}\nClique pour voir quoi faire." : message,
                    TextWrapping = TextWrapping.Wrap,
                },
            },
        };
        var minuterie = new DispatcherTimer { Interval = TimeSpan.FromSeconds(10) };
        minuterie.Tick += (_, _) => fenetre.Close();
        fenetre.Closed += (_, _) =>
        {
            minuterie.Stop();
            _echecAffiche = false;
        };
        fenetre.PointerPressed += (_, _) =>
        {
            fenetre.Close();
            ouvrir();
        };
        fenetre.Opened += (_, _) =>
        {
            if (fenetre.Screens.Primary is not { } ecran) return;
            var taille = PixelSize.FromSize(fenetre.ClientSize, ecran.Scaling);
            var marge = (int)(Marge * ecran.Scaling);
            fenetre.Position = new PixelPoint(
                ecran.WorkingArea.Right - taille.Width - marge, ecran.WorkingArea.Bottom - taille.Height - marge);
        };
        _courante = fenetre;
        _echecAffiche = echec;
        fenetre.Show();
        minuterie.Start();
    }
}

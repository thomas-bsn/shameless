using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text.Json;
using Shameless.Companion.Core;

namespace Shameless.Companion.App;

/// <summary>
/// Un secret chiffré avec DPAPI (portée utilisateur Windows) dans %LOCALAPPDATA%\Shameless\Companion.
/// Windows seulement : compile partout, mais n'a pas été exécuté hors Windows.
/// </summary>
[SupportedOSPlatform("windows")]
public abstract class FichierDpapi<T>(string nom) where T : class
{
    private readonly string _chemin = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Shameless", "Companion", nom);

    public T? Lire()
    {
        try
        {
            if (!File.Exists(_chemin)) return null;
            var clair = ProtectedData.Unprotect(File.ReadAllBytes(_chemin), null, DataProtectionScope.CurrentUser);
            return JsonSerializer.Deserialize<T>(clair);
        }
        catch (Exception e) when (e is CryptographicException or JsonException or IOException)
        {
            // Fichier illisible (autre utilisateur, corrompu) : comme s'il n'y avait rien.
            return null;
        }
    }

    public void Ecrire(T valeur)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_chemin)!);
        var clair = JsonSerializer.SerializeToUtf8Bytes(valeur);
        File.WriteAllBytes(_chemin, ProtectedData.Protect(clair, null, DataProtectionScope.CurrentUser));
    }

    public void Effacer()
    {
        if (File.Exists(_chemin)) File.Delete(_chemin);
    }
}

/// <summary>Le Code Companion de la Série.</summary>
[SupportedOSPlatform("windows")]
public sealed class StockageDpapi() : FichierDpapi<IdentifiantsCompanion>("identifiants.bin"), IStockageIdentifiants;

/// <summary>La connexion Discord.</summary>
[SupportedOSPlatform("windows")]
public sealed class SessionDpapi() : FichierDpapi<SessionDiscord>("discord.bin"), IStockageSession;

using System.Reflection;

namespace Shameless.Companion.App;

/// <summary>L'Instance de cet exécutable. Seule une version Debug laisse changer son adresse.</summary>
public static class InstanceOfficielle
{
    public static string Url { get; } = typeof(InstanceOfficielle).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().Single(a => a.Key == "UrlInstance").Value!;

#if DEBUG
    public static bool Modifiable => true;
#else
    public static bool Modifiable => false;
#endif
}

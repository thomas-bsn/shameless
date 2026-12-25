using System.Net;
using System.Net.Sockets;

namespace Shameless.Application.Bot;

/// <summary>L'adresse d'Uchuu : une origine <c>https://</c>, ou <c>http://</c> sur localhost ou un réseau privé.</summary>
public static class AdresseDuBot
{
    /// <summary>L'origine, sans « / » final ; null si ce n'en est pas une acceptable.</summary>
    public static string? Lire(string saisie)
    {
        if (!Uri.TryCreate(saisie, UriKind.Absolute, out var uri)) return null;
        if (uri.UserInfo != "" || uri.PathAndQuery != "/" || uri.Fragment != "") return null;
        if (uri.Scheme != Uri.UriSchemeHttps && !(uri.Scheme == Uri.UriSchemeHttp && EstPrive(uri))) return null;
        return uri.GetLeftPart(UriPartial.Authority);
    }

    // Les adresses de lien local (169.254.x.x, fe80::) sont refusées : c'est là que les hébergeurs servent leurs secrets.
    private static readonly IPAddress MetadonneesDuCloud = IPAddress.Parse("fd00:ec2::254");

    /// <summary>localhost, adresse IP privée, nom en <c>.local</c> ou nom sans point (service Docker), comme dans le Wizard.</summary>
    private static bool EstPrive(Uri uri)
    {
        if (!IPAddress.TryParse(uri.DnsSafeHost, out var ip))
            return !uri.Host.Contains('.') || uri.Host.EndsWith(".localhost") || uri.Host.EndsWith(".local");
        if (IPAddress.IsLoopback(ip)) return true;
        if (ip.AddressFamily == AddressFamily.InterNetworkV6) return ip.IsIPv6UniqueLocal && !ip.Equals(MetadonneesDuCloud);
        var o = ip.GetAddressBytes();
        return o[0] == 10 || (o[0] == 172 && o[1] is >= 16 and <= 31) || (o[0] == 192 && o[1] == 168);
    }
}

namespace Shameless.Application.Services;

/// <summary>Les meilleurs champions du dernier calcul, avec l'empreinte des données lues ; un redémarrage l'oublie.</summary>
public sealed class CacheDesMeilleursChampions
{
    public sealed record Resultat(string Empreinte, Dictionary<int, List<string>> ParJoueur);

    public volatile Resultat? Dernier;
}

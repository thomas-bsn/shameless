namespace Shameless.Application.Entities;

/// <summary>
/// Les réglages changés dans Admin > Réglages (ADR 0025). Une seule ligne, créée par la migration ; un champ null
/// laisse son repli en service : la variable d'environnement, sinon la valeur par défaut.
/// </summary>
public class ReglagesInstance
{
    public const int IdUnique = 1;

    public int Id { get; set; } = IdUnique;

    /// <summary>La clé Riot chiffrée par DataProtection. Vide : retirée exprès, même si une variable en donne une.</summary>
    public string? CleRiot { get; set; }
    public bool? ActualisationActive { get; set; }
    public int? ActualisationHeures { get; set; }
    public int? FermetureSoireeMinutes { get; set; }
    public int? DureeDuVoteMinutes { get; set; }
    public int? TailleMaxClipMo { get; set; }
    public string? FuseauHoraire { get; set; }
    public bool? SitePublic { get; set; }
    public bool? FondEnClips { get; set; }
    public ThemeDuSite? Theme { get; set; }
}

/// <summary>La tenue de saison du site, une seule à la fois.</summary>
public enum ThemeDuSite { Aucun, Noel, Ramadan }

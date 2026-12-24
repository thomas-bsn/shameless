namespace Shameless.Application.Entities;

public class User
{
    public int Id { get; set; }
    public long DiscordId { get; set; }
    public string? DiscordUsername { get; set; }
    /// <summary>La photo de Discord, relue à chaque connexion.</summary>
    public string? DiscordAvatarUrl { get; set; }

    /// <summary>La photo choisie sur le site (URL) ; null : celle de Discord.</summary>
    public string? PhotoChoisie { get; set; }

    /// <summary>La photo à montrer partout.</summary>
    public string? AvatarUrl => PhotoChoisie ?? DiscordAvatarUrl;

    /// <summary>La valeur de <see cref="BanniereChoisie"/> qui désigne la bannière de Discord, même si elle change ensuite.</summary>
    public const string BanniereDeDiscord = "discord";

    /// <summary>La bannière choisie sur le site : une URL ou <see cref="BanniereDeDiscord"/> ; null : le champion le plus joué.</summary>
    public string? BanniereChoisie { get; set; }

    /// <summary>La bannière choisie à montrer ; null : le champion le plus joué.</summary>
    public string? BanniereAffichee => BanniereChoisie == BanniereDeDiscord ? BannerUrl : BanniereChoisie;

    /// <summary>Bannière Discord (GIF si animée) ; null si l'Utilisateur n'en a pas.</summary>
    public string? BannerUrl { get; set; }

    /// <summary>Couleur d'accent Discord (« #RRGGBB »), repli quand il n'y a pas de bannière.</summary>
    public string? BannerColor { get; set; }

    /// <summary>Le Joueur auquel cet Utilisateur est lié (au plus un) ; plusieurs Utilisateurs peuvent viser le même (ADR 0018).</summary>
    public int? PlayerId { get; set; }
    public Player? Player { get; set; }

    /// <summary>Quand le lien a été fait : le plus ancien des Utilisateurs d'un Joueur en est le Discord principal.</summary>
    public DateTime? PlayerLinkedAt { get; set; }

    public UserRole Role { get; set; } = UserRole.Utilisateur;

    /// <summary>Qui a donné le rôle actuel : un pseudo, ou « ligne de commande » / « configuration ». « Promu par X, le JJ/MM/AAAA » (ADR 0017).</summary>
    public string? PromotedBy { get; set; }
    public DateTime? PromotedAt { get; set; }
}

/// <summary>Les trois rôles de l'ADR 0017. L'ordre compte : un rôle supérieur englobe les droits du précédent.</summary>
public enum UserRole
{
    Utilisateur,
    Administrateur,
    Superadministrateur
}

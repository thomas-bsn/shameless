namespace Shameless.Application.Entities;

/// <summary>
/// La liaison avec Uchuu faite depuis Admin > Bot, et le code qui attend d'être échangé (ADR 0024). Une seule
/// ligne, créée par la migration : tout y est null tant que rien n'est lié.
/// </summary>
public class LiaisonBot
{
    public const int IdUnique = 1;

    public int Id { get; set; } = IdUnique;

    /// <summary>L'empreinte SHA-256 du code en attente : le code lui-même n'est jamais enregistré.</summary>
    public string? CodeEmpreinte { get; set; }
    public DateTime? CodeExpireLe { get; set; }

    public string? BotUrl { get; set; }

    /// <summary>Les trois secrets, chiffrés par DataProtection.</summary>
    public string? Secrets { get; set; }
    public DateTime? LieeLe { get; set; }
}

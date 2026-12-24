namespace Shameless.Application.Entities;

/// <summary>Une image envoyée par un Utilisateur pour son profil : une seule par partie, la nouvelle remplace l'ancienne.</summary>
public class ImageDeProfil
{
    public Guid Id { get; set; }
    public int UserId { get; set; }
    public PartieDuProfil Partie { get; set; }

    /// <summary>Un JPEG, réduit par le site avant l'envoi.</summary>
    public byte[] Contenu { get; set; } = [];
}

public enum PartieDuProfil { Photo, Banniere }

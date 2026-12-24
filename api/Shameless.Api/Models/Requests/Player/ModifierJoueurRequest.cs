using System.ComponentModel.DataAnnotations;

namespace Shameless.Api.Models.Requests.Player;

public sealed class ModifierJoueurRequest
{
    [Required, StringLength(50)]
    public required string Prenom { get; init; }

    /// <summary>« Pseudo#TAG ». Un autre Compte Riot que l'actuel remplace celui du Joueur.</summary>
    [Required, StringLength(50)]
    public required string RiotId { get; init; }
}

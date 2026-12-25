using System.ComponentModel.DataAnnotations;

namespace Shameless.Api.Models.Requests.Companion;

/// <summary>Le billet rapporté par le navigateur, et le secret gardé par le Companion.</summary>
public sealed record JetonCompanionRequest([Required] string Billet, [Required] string Secret);

/// <param name="Puuid">Le compte ouvert dans le client LoL, null s'il est fermé.</param>
/// <param name="Lier">null : lier si rien ne s'y oppose ; true : la personne a confirmé ; false : elle a refusé.</param>
public sealed record CompteCompanionRequest(string? Puuid, bool? Lier);

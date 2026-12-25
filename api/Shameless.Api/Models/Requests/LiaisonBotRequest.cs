namespace Shameless.Api.Models.Requests;

/// <param name="Code">Le secret contenu dans le code collé dans Uchuu.</param>
/// <param name="BotUrl">L'adresse publique d'Uchuu, sans chemin.</param>
public sealed record LiaisonBotRequest(string Code, string BotUrl);

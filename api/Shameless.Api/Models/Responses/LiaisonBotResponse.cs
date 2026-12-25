namespace Shameless.Api.Models.Responses;

/// <summary>Les trois secrets neufs, donnés à Uchuu une seule fois (équivalents des variables de l'ADR 0016).</summary>
/// <param name="BotApiKey">La clé que l'API présente au bot.</param>
/// <param name="WebhookSecret">Le secret qui signe les webhooks.</param>
/// <param name="BotToApiKey">La clé que le bot présente à l'API.</param>
public sealed record LiaisonBotResponse(string BotApiKey, string WebhookSecret, string BotToApiKey, string? WebUrl);

using System.Text.Json;
using Shameless.Application.Companion;

namespace Shameless.Api.Models.Requests.Companion;

/// <summary>
/// Le replay d'une partie, en données brutes du client LoL (ADR 0026) : l'identifiant Riot de son Rapport,
/// la réponse de <c>/lol-match-history/v1/game-timelines/{gameId}</c>, et de
/// <c>/lol-match-history/v1/games/{gameId}</c> seulement ce qui relie un participant à son joueur :
/// <c>participantIdentities</c> (participantId, player.puuid) et <c>participants</c> (participantId, teamId, championId).
/// </summary>
public sealed record ReplayDeGameRequest(
    string RiotMatchId, JsonElement Timeline, JsonElement ParticipantIdentities, JsonElement Participants)
{
    public ReplayDuCompanion ToReplay() => new(Timeline, ParticipantIdentities, Participants);
}

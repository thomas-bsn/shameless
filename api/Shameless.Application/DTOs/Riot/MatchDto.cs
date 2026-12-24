namespace Shameless.Application.DTOs.Riot;

public sealed record MatchResponse(MatchInfo? Info);
public sealed record MatchInfo(List<MatchParticipant>? Participants);
public sealed record MatchParticipant(string Puuid, string TeamPosition, string? ChampionName = null);

/// <summary>Le poste et le champion (id Data Dragon) les plus joués dans les dernières parties de SoloQ.</summary>
public sealed record ProfilSoloQ(string? Role, string? Champion);

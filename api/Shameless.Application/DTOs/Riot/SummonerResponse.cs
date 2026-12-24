namespace Shameless.Application.DTOs.Riot;
using System.Text.Json.Serialization;

public class SummonerResponse
{
    [JsonPropertyName("profileIconId")]
    public int ProfileIconId { get; set; }
}
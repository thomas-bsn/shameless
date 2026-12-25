namespace Shameless.Api.Models.Requests;

public sealed record CleRiotRequest(string Cle)
{
    // Un record s'écrit avec ses valeurs : la clé ne doit finir dans aucun log.
    public override string ToString() => nameof(CleRiotRequest);
}

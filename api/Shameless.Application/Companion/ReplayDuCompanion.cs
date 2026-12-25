using System.Text.Json;
using Shameless.Application.DTOs.Match;
using Shameless.Application.Entities;
using Shameless.Application.Stats;

namespace Shameless.Application.Companion;

/// <summary>
/// Le replay envoyé par le Companion : la timeline brute du client LoL (une frame par minute) et de quoi
/// relier ses participants (n° 1 à 10) aux joueurs, car elle ne porte ni PUUID ni champion. L'API du client
/// n'est pas officielle : tout champ peut manquer ou changer de type, la ligne concernée est alors omise.
/// </summary>
public sealed record ReplayDuCompanion(
    JsonElement Timeline, JsonElement ParticipantIdentities, JsonElement Participants)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public string ToJson() => JsonSerializer.Serialize(new
    {
        timeline = Timeline,
        // Un champ absent de la requête est un JsonElement vide, qui ne se sérialise pas.
        participantIdentities = ParticipantIdentities.ValueKind == JsonValueKind.Undefined ? (JsonElement?)null : ParticipantIdentities,
        participants = Participants
    }, Json);

    public static ReplayDuCompanion Lire(string json) => JsonSerializer.Deserialize<ReplayDuCompanion>(json, Json)!;

    /// <summary>Pourquoi ce replay est inutilisable, ou null.</summary>
    public string? Invalidite()
    {
        if (!Liste(Champ(Timeline, "frames")).Any())
            return "Le replay porte la timeline de la partie, avec au moins une frame.";
        if (!Liste(Participants).Any())
            return "Le replay porte les participants de la partie.";
        return null;
    }

    /// <summary>Le replay lisible de cette game, ou null si rien n'y est exploitable.</summary>
    /// <param name="championsParCle">L'id Data Dragon par id numérique du client ; peut être vide.</param>
    public ReplayDeGameResponse? Convertir(CustomGame game, IReadOnlyDictionary<string, string> championsParCle)
    {
        var joueurs = JoueursDe(game, championsParCle, out var sidesInverses);
        var sideDe = joueurs.ToDictionary(j => j.Joueur, j => j.Side);
        int? Connu(int? numero) => numero is { } n && sideDe.ContainsKey(n) ? n : null;

        var positions = new List<PositionDuReplay>();
        var mesures = new List<MesureDuReplay>();
        var evenements = new List<EvenementDuReplay>();
        var fin = 0;
        foreach (var frame in Liste(Champ(Timeline, "frames")))
        {
            foreach (var evenement in Liste(Champ(frame, "events")))
                if (Evenement(evenement) is { } lu)
                    evenements.Add(lu);

            if (Entier(frame, "timestamp") is not { } t) continue;
            fin = Math.Max(fin, t);
            var etats = Champ(frame, "participantFrames");
            if (etats.ValueKind != JsonValueKind.Object) continue;
            foreach (var etat in etats.EnumerateObject())
            {
                var cle = int.TryParse(etat.Name, out var n) ? n : (int?)null;
                if (Connu(Entier(etat.Value, "participantId") ?? cle) is not { } joueur) continue;
                if (Position(etat.Value) is var (x, y))
                    positions.Add(new PositionDuReplay(t, joueur, x, y));
                if (Entier(etat.Value, "totalGold") is { } or
                    && Entier(etat.Value, "minionsKilled") is { } sbires
                    && Entier(etat.Value, "jungleMinionsKilled") is { } monstres)
                    mesures.Add(new MesureDuReplay(t, joueur, or, sbires + monstres, Entier(etat.Value, "level")));
            }
        }
        if (positions.Count == 0) return null;

        return new ReplayDeGameResponse(
            game.Id,
            Math.Max(fin, evenements.Select(e => e.T).DefaultIfEmpty().Max()),
            TrajetsEstimes: true,
            joueurs,
            positions.OrderBy(p => p.T).ThenBy(p => p.Joueur).ToList(),
            mesures.OrderBy(m => m.T).ThenBy(m => m.Joueur).ToList(),
            evenements.OrderBy(e => e.T).ToList());

        EvenementDuReplay? Evenement(JsonElement e)
        {
            (string Type, string? Detail)? nature = Texte(e, "type") switch
            {
                "CHAMPION_KILL" => ("kill", null),
                "ELITE_MONSTER_KILL" => ("objectif", Texte(e, "monsterType") switch
                {
                    "DRAGON" => "dragon",
                    "BARON_NASHOR" => "baron",
                    "RIFTHERALD" => "herald",
                    "HORDE" => "grubs",
                    "ATAKHAN" => "atakhan",
                    _ => "autre"
                }),
                "BUILDING_KILL" => ("batiment", Texte(e, "buildingType") switch
                {
                    "TOWER_BUILDING" => "tour",
                    "INHIBITOR_BUILDING" => "inhibiteur",
                    _ => "autre"
                }),
                _ => null
            };
            if (nature is not var (type, detail) || Entier(e, "timestamp") is not { } t) return null;

            var tueur = Connu(Entier(e, "killerId"));
            var side = tueur is { } n ? sideDe[n] : null;
            // Un bâtiment tombé sous les sbires n'a pas de tueur ; son teamId est celui de l'équipe qui le perd.
            if (side == null && type == "batiment" && SideDuClient(e, sidesInverses) is { } perdant)
                side = Sides.Other(perdant);
            var position = Position(e);
            return new EvenementDuReplay(
                t, type, position?.X, position?.Y, side, detail, tueur, Connu(Entier(e, "victimId")),
                Liste(Champ(e, "assistingParticipantIds")).Select(a => Connu(Entier(a))).OfType<int>().ToList(),
                detail == "dragon" ? ElementDuDragon(Texte(e, "monsterSubType")) : null);
        }
    }

    private static string? ElementDuDragon(string? sousType) => sousType switch
    {
        "HEXTECH_DRAGON" => "hextech",
        "EARTH_DRAGON" => "earth",
        "WATER_DRAGON" => "water",
        "FIRE_DRAGON" => "fire",
        "AIR_DRAGON" => "air",
        "CHEMTECH_DRAGON" => "chemtech",
        "ELDER_DRAGON" => "elder",
        _ => null
    };

    /// <summary>
    /// Les participants reliés aux joueurs de la game : par PUUID, ou, si le client n'en donne pas un propre
    /// au joueur, par le champion quand il est unique dans la game. Jamais par leur ordre. L'Équipe et le Side
    /// sont ceux de la game ; un joueur introuvable garde le side du client, inversé si celui des autres l'est.
    /// </summary>
    private List<JoueurDuReplay> JoueursDe(
        CustomGame game, IReadOnlyDictionary<string, string> championsParCle, out bool sidesInverses)
    {
        var puuids = Liste(ParticipantIdentities)
            .Select(i => (Numero: Entier(i, "participantId"), Puuid: Texte(Champ(i, "player"), "puuid")))
            .Where(i => i.Numero != null && !string.IsNullOrEmpty(i.Puuid))
            .GroupBy(i => i.Puuid!).Where(g => g.Count() == 1) // les bots partagent un même PUUID nul
            .Select(g => g.Single()).DistinctBy(i => i.Numero)
            .ToDictionary(i => i.Numero!.Value, i => i.Puuid!);
        var detectes = Liste(Participants)
            .Select(p => (Numero: Entier(p, "participantId"), Json: p, Champion: ChampionDe(p)))
            .Where(p => p.Numero is >= 1 and <= 10)
            .DistinctBy(p => p.Numero)
            .OrderBy(p => p.Numero)
            .Select(p => (Numero: p.Numero!.Value, p.Json, p.Champion))
            .ToList();

        var trouves = detectes.ToDictionary(d => d.Numero, d => ParticipantDe(d.Numero, d.Champion));
        var memeSide = detectes
            .Select(d => (Trouve: trouves[d.Numero]?.Side, Client: SideDuClient(d.Json, false)))
            .Where(s => s.Trouve != null && s.Client != null)
            .Select(s => s.Trouve == s.Client).ToList();
        var inverses = sidesInverses = memeSide.Count(m => !m) > memeSide.Count(m => m);

        var joueurs = new List<JoueurDuReplay>();
        foreach (var (numero, json, champion) in detectes)
        {
            var participant = trouves[numero];
            // Sans joueur ni side, son Équipe serait devinée.
            if ((participant?.Side ?? SideDuClient(json, inverses)) is not { } side) continue;
            joueurs.Add(new JoueurDuReplay(
                numero, participant?.PlayerId, participant?.Player.Prenom ?? $"Joueur {numero}",
                participant == null ? champion : ValeursEffectives.Champion(participant) ?? champion,
                game.EquipeOn(side), side));
        }
        return joueurs;

        string? ChampionDe(JsonElement participant) =>
            Entier(participant, "championId") is { } cle
                ? championsParCle.GetValueOrDefault(cle.ToString(System.Globalization.CultureInfo.InvariantCulture))
                : null;

        CustomGameParticipant? ParticipantDe(int numero, string? champion)
        {
            if (puuids.TryGetValue(numero, out var puuid))
                return game.Participants.FirstOrDefault(p => p.Player.PUUID == puuid);
            if (champion == null || detectes.Count(d => d.Champion == champion) != 1) return null;
            var candidats = game.Participants.Where(p => ValeursEffectives.ChampionOrigine(p) == champion).ToList();
            return candidats is [var seul] && !puuids.ContainsValue(seul.Player.PUUID) ? seul : null;
        }
    }

    private static string? SideDuClient(JsonElement element, bool inverse) => Entier(element, "teamId") switch
    {
        100 => inverse ? Sides.Red : Sides.Blue,
        200 => inverse ? Sides.Blue : Sides.Red,
        _ => null
    };

    private static (int X, int Y)? Position(JsonElement element)
    {
        var position = Champ(element, "position");
        return Entier(position, "x") is { } x && Entier(position, "y") is { } y ? (x, y) : null;
    }

    private static JsonElement Champ(JsonElement objet, string nom) =>
        objet.ValueKind == JsonValueKind.Object && objet.TryGetProperty(nom, out var valeur) ? valeur : default;

    private static IEnumerable<JsonElement> Liste(JsonElement element) =>
        element.ValueKind == JsonValueKind.Array ? element.EnumerateArray() : [];

    private static int? Entier(JsonElement objet, string nom) => Entier(Champ(objet, nom));

    private static int? Entier(JsonElement element) =>
        element.ValueKind == JsonValueKind.Number && element.TryGetDouble(out var valeur) && Math.Abs(valeur) < int.MaxValue
            ? (int)valeur
            : null;

    private static string? Texte(JsonElement objet, string nom) =>
        Champ(objet, nom) is { ValueKind: JsonValueKind.String } texte ? texte.GetString() : null;
}

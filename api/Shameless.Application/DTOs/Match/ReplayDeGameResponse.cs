namespace Shameless.Application.DTOs.Match;

/// <summary>
/// Le Replay d'une game, dans un format indépendant de sa source (ADR 0026). Les temps <c>t</c> sont en
/// millisecondes depuis le début ; les coordonnées sont celles du jeu, origine en bas à gauche, d'environ
/// -120 à 14 900. Une donnée absente n'a pas de ligne : rien n'est lu comme zéro. Les listes sont triées par <c>t</c>.
/// </summary>
/// <param name="TrajetsEstimes">Vrai quand la source ne donne qu'une position par minute environ.</param>
public sealed record ReplayDeGameResponse(
    int GameId,
    int DureeMs,
    bool TrajetsEstimes,
    IReadOnlyList<JoueurDuReplay> Joueurs,
    IReadOnlyList<PositionDuReplay> Positions,
    IReadOnlyList<MesureDuReplay> Mesures,
    IReadOnlyList<EvenementDuReplay> Evenements);

/// <param name="Joueur">Un numéro propre à ce replay (1 à 10), pas un id de base.</param>
/// <param name="PlayerId">Le Joueur de la game, null s'il est introuvable (joueur remplacé par une correction).</param>
/// <param name="Prenom">Son prénom, ou « Joueur N » s'il est introuvable.</param>
/// <param name="ChampionId">L'id Data Dragon du champion joué, null si inconnu.</param>
/// <param name="Equipe">« A » ou « B », d'après la game enregistrée.</param>
/// <param name="Side">« blue » ou « red », d'après la game enregistrée.</param>
public sealed record JoueurDuReplay(int Joueur, int? PlayerId, string Prenom, string? ChampionId, string Equipe, string Side);

public sealed record PositionDuReplay(int T, int Joueur, int X, int Y);

/// <param name="Or">L'or total gagné.</param>
/// <param name="Cs">Sbires et monstres de la jungle.</param>
/// <param name="Niveau">Son niveau, null si inconnu.</param>
public sealed record MesureDuReplay(int T, int Joueur, int Or, int Cs, int? Niveau = null);

/// <param name="Type">« kill », « objectif » ou « batiment ».</param>
/// <param name="Side">Le side de l'équipe qui réussit l'action, null si inconnu (mort sans tueur).</param>
/// <param name="Detail">« dragon », « baron », « herald », « grubs », « atakhan », « tour », « inhibiteur » ou « autre » ; null pour un kill.</param>
/// <param name="Element">Pour un dragon : « hextech », « earth », « water », « fire », « air », « chemtech » ou « elder » ; null si inconnu.</param>
public sealed record EvenementDuReplay(
    int T, string Type, int? X, int? Y, string? Side, string? Detail, int? Tueur, int? Victime, IReadOnlyList<int> Assistants,
    string? Element = null);

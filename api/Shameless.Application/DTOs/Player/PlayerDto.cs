namespace Shameless.Application.DTOs.Players;

public class PlayerDto
{
    public int Id { get; set; }
    public required string Prenom { get; set; }
    public required string RiotId { get; set; }
    public required string? Puuid { get; set; }
    public string? RankTier { get; set; }
    public int? RankDivision { get; set; }
    public string? MainRole { get; set; }
    public int? Lp { get; set; }
    /// <summary>Rang actuel en file Flex ; null si le Joueur n'y est pas classé.</summary>
    public string? FlexRankTier { get; set; }
    public int? FlexRankDivision { get; set; }
    public int? FlexLp { get; set; }
    public string? PeakTier { get; set; }
    public int? PeakDivision { get; set; }
    public string? PeakSeason { get; set; }
    public int PeakLp { get; set; } = 0;
    public decimal CurrentCost { get; set; }
    /// <summary>La photo du Joueur : choisie, sinon son icône Riot, sinon Discord ; null sans aucune des trois.</summary>
    public string? AvatarUrl { get; set; }

    /// <summary>La bannière choisie par son Discord principal ; null : montrer le champion le plus joué.</summary>
    public string? BanniereUrl { get; set; }
    /// <summary>
    /// Évolution du cost depuis le cost final du dernier mois enregistré avant le mois courant
    /// (positive : le Joueur monte) ; null sans mois précédent. Renseignée par la liste des Joueurs.
    /// </summary>
    public decimal? CostEvolution { get; set; }
    /// <summary>
    /// Le champion le plus joué en customs (id Data Dragon), corrections comprises, à défaut dans ses dernières
    /// SoloQ ; null sans l'un ni l'autre. Les customs sont renseignées par la liste des Joueurs.
    /// </summary>
    public string? ChampionFavori { get; set; }
    /// <summary>
    /// Ses champions en custom à mettre en avant, trois au plus (id Data Dragon) : les meilleures notes moyennes, puis
    /// les plus joués ; vide sans custom. Renseignés par la liste des Joueurs.
    /// </summary>
    public List<string> MeilleursChampions { get; set; } = [];
}
using Shameless.Application.DTOs.Players;
using Shameless.Application.Cost;
using Shameless.Application.DTOs.Riot;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;
using Shameless.Application.Riot;
using Shameless.Application.Joueurs;
using Microsoft.Extensions.Logging;

namespace Shameless.Application.Services;

public class PlayerService : IPlayerService
{
    private readonly IPlayerRepository _players;
    private readonly IRiotService _riot;
    private readonly IPeaksOpgg _opgg;
    private readonly IUserRepository _users;
    private readonly ILogger<PlayerService> _logger;
    private readonly IPlayerMonthlyCostRepository _monthlyCosts;
    private readonly ICustomGameRepository _games;
    private readonly CacheDesMeilleursChampions _cache;
    private readonly TimeProvider _clock;
    private readonly CostCalculationService _costs;

    public PlayerService(
        IPlayerRepository players, 
        IPlayerMonthlyCostRepository monthlyCosts,
        ICustomGameRepository games,
        CacheDesMeilleursChampions cache,
        TimeProvider clock,
        CostCalculationService costs,
        IRiotService riot, 
        IPeaksOpgg opgg,
        IUserRepository users,
        ILogger<PlayerService> logger)
    {
        _players = players;
        _monthlyCosts = monthlyCosts;
        _games = games;
        _cache = cache;
        _clock = clock;
        _costs = costs;
        _users = users;
        _riot = riot;
        _opgg = opgg;
        _logger = logger;
    }

    public async Task<List<PlayerDto>> GetPlayersAsync()
    {
        var players = await _players.GetAllAsync();
        var maintenant = _clock.GetUtcNow().UtcDateTime;
        var precedents = await _monthlyCosts.GetCostsFinauxDuMoisAsync(new DateOnly(maintenant.Year, maintenant.Month, 1).AddMonths(-1));
        var favoris = await _players.GetChampionsFavorisAsync();
        var meilleurs = await MeilleursChampionsAsync();
        foreach (var player in players)
        {
            player.CostEvolution = precedents.TryGetValue(player.Id, out var avant) ? player.CurrentCost - avant : null;
            player.ChampionFavori = favoris.GetValueOrDefault(player.Id) ?? player.ChampionFavori;
            player.MeilleursChampions = meilleurs.GetValueOrDefault(player.Id) ?? [];
        }
        return players;
    }

    /// <summary>Relire toutes les notes est lent : le résultat sert tant que l'empreinte, prise avant la lecture, ne change pas.</summary>
    private async Task<Dictionary<int, List<string>>> MeilleursChampionsAsync()
    {
        var empreinte = await _games.GetEmpreinteDesNotesAsync();
        if (_cache.Dernier is { } dernier && dernier.Empreinte == empreinte) return dernier.ParJoueur;

        var parJoueur = MeilleursChampions.ParJoueur(await _games.GetCompletedGamesPourLesNotesAsync());
        _cache.Dernier = new(empreinte, parJoueur);
        return parJoueur;
    }

    public Task<PlayerDto?> GetPlayerAsync(int playerId) =>
        _players.GetDtoByIdAsync(playerId);

    public async Task<string?> GetMeilleurChampionAsync(int playerId) =>
        (await MeilleursChampionsAsync()).GetValueOrDefault(playerId)?.FirstOrDefault()
        ?? (await _players.GetByIdAsync(playerId))?.ChampionSoloQ;

    public async Task<(AjouterJoueurResult Resultat, PlayerResponse? Joueur)> CreatePlayerAsync(string prenom, string riotId)
    {
        prenom = prenom.Trim();
        riotId = riotId.Trim();
        string? puuid;
        try { puuid = await _riot.GetPuuidFromRiotIdAsync(riotId); }
        catch (ArgumentException) { puuid = null; }
        if (string.IsNullOrWhiteSpace(puuid)) return (AjouterJoueurResult.CompteRiotIntrouvable, null);

        if ((await _players.GetByPuuidsAsync([puuid])).FirstOrDefault() is { } connu)
            return connu.RetireLe is null
                ? (AjouterJoueurResult.DejaJoueur, null)
                : (AjouterJoueurResult.Ajoute, await FaireRevenirAsync(connu, prenom, riotId));

        // Seulement le compte et les rangs : le reste demande une vingtaine d'appels à Riot et vient après
        // (CompletionDesJoueursJob).
        var ranks = await _riot.GetRanksFromPuuidAsync(puuid);
        var (tier, division) = NormalizeRank(ranks.Solo);
        var (flexTier, flexDivision) = NormalizeRank(ranks.Flex);

        return (AjouterJoueurResult.Ajoute, Reponse(await _players.AddAsync(new PlayerDto
        {
            Prenom = prenom,
            RiotId = riotId,
            Puuid = puuid,
            RankTier = tier,
            RankDivision = division,
            Lp = ranks.Solo?.LP,
            FlexRankTier = flexTier,
            FlexRankDivision = flexDivision,
            FlexLp = ranks.Flex?.LP,
            // Le Rang SoloQ donne le cost initial ; le Peak, déclaré ensuite, peut le relever (ADR 0035).
            CurrentCost = ReglesDuCost.CostDuRang(tier, division)
        })));
    }

    public async Task CompleterAsync(int playerId)
    {
        if (await _players.GetDtoByIdAsync(playerId) is not { } player) return;
        // En premier : le Peak change le cost, il ne doit pas attendre la quinzaine d'appels du rôle.
        // Sans le rang, lu à l'ajout : il a pu l'être pour un autre Compte Riot depuis.
        await TryRefreshPeakAsync(playerId, relireOpgg: true, rangLu: false);
        await TryRefreshMainRoleAsync(player);
        // En dernier : l'icône marque un Joueur complet, un arrêt entre les deux recommence tout.
        await RefreshIconeAsync(player);
    }

    /// <summary>Un Joueur retiré revient avec ses games, son cost et son rôle ; ses rangs sont relus, un échec de Riot garde les anciens.</summary>
    private async Task<PlayerResponse> FaireRevenirAsync(Player player, string prenom, string riotId)
    {
        player.RetireLe = null;
        player.Prenom = prenom;
        player.RiotId = riotId;
        await _players.UpdateAsync(player);
        await TryRefreshRanksAsync((await _players.GetDtoByIdAsync(player.Id))!);
        return Reponse((await _players.GetDtoByIdAsync(player.Id))!);
    }

    private static PlayerResponse Reponse(PlayerDto player) => new()
    {
        Id = player.Id,
        Prenom = player.Prenom,
        RiotId = player.RiotId,
        RankTier = player.RankTier,
        RankDivision = player.RankDivision,
        Lp = player.Lp,
        CurrentCost = player.CurrentCost,
        IsPlacement = player.IsPlacement
    };

    public async Task<RetirerJoueurResult> RetirerAsync(int playerId)
    {
        if (await _players.GetByIdAsync(playerId) is not { RetireLe: null }) return RetirerJoueurResult.PlayerNotFound;
        if (await _players.EstDansUneSerieEnCoursAsync(playerId)) return RetirerJoueurResult.SerieEnCours;

        await _players.RetirerAsync(playerId);
        return RetirerJoueurResult.Retire;
    }

    public async Task RefreshRiotIdsAsync()
    {
        var players = await _players.GetAllAsync();

        foreach (var player in players)
        {
            if (string.IsNullOrEmpty(player.Puuid)) continue;

            try
            {
                var riotId = await _riot.GetRiotIdFromPuuidAsync(player.Puuid);

                if (riotId == null) continue;

                if (player.RiotId != riotId)
                    await _players.UpdateRiotIdAsync(player.Id, riotId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to refresh RiotId for player {PlayerId} ({PUUID})", player.Id, player.Puuid);
            }
        }
    }
    
    public async Task<LinkResult> LinkPlayerAsync(string discordUserId, int playerId, string? username, string? avatarUrl)
    {
        var player = await _players.GetByIdAsync(playerId);
        if (player is not { RetireLe: null }) return LinkResult.PlayerNotFound;

        var discordIdLong = long.Parse(discordUserId);
        var user = await _users.GetByDiscordIdAsync(discordIdLong);

        // Sans vérification (ADR 0018) : un Joueur déjà lié accepte d'autres Utilisateurs. Un Utilisateur,
        // lui, n'a qu'un Joueur : il se délie d'abord pour en changer.
        if (user?.PlayerId is { } actuel && actuel != playerId)
            return LinkResult.AlreadyLinkedToAnotherPlayer;

        user ??= await _users.CreateAsync(discordIdLong, username, avatarUrl);

        await _players.LinkUserAsync(playerId, user.Id);
        return LinkResult.Linked;
    }
    
    public async Task<bool> UnlinkPlayerAsync(string discordUserId)
    {
        var user = await _users.GetByDiscordIdAsync(long.Parse(discordUserId));
        return user is not null && await _players.UnlinkUserAsync(user.Id);
    }

    public async Task<CommandResult<bool>> SupprimerLeCompteAsync(string discordUserId)
    {
        const string Dernier = "Tu es le dernier Superadministrateur : nommes-en un autre avant de supprimer ton compte.";
        var discordId = long.Parse(discordUserId);
        // Déjà supprimé, depuis un autre onglet : rien à refaire.
        if (await _users.GetByDiscordIdAsync(discordId) is not { } user) return CommandResult<bool>.Ok(true);
        if (user.Role == UserRole.Superadministrateur && (await _users.ListByRoleAsync(UserRole.Superadministrateur)).Count == 1)
            return CommandResult<bool>.Conflict(Dernier);

        // Délier d'abord : un autre Compte Discord du Joueur devient le principal.
        await _players.UnlinkUserAsync(user.Id);
        return await _users.SupprimerAsync(discordId) ? CommandResult<bool>.Ok(true) : CommandResult<bool>.Conflict(Dernier);
    }

    public async Task<ModifierJoueurResult> ModifierAsync(int playerId, string prenom, string riotId)
    {
        var player = await _players.GetByIdAsync(playerId);
        if (player is null) return ModifierJoueurResult.PlayerNotFound;

        prenom = prenom.Trim();
        riotId = riotId.Trim();
        var autreCompte = false;
        // Changer seulement le prénom n'a pas besoin de Riot.
        if (riotId != player.RiotId)
        {
            string? puuid;
            try { puuid = await _riot.GetPuuidFromRiotIdAsync(riotId); }
            catch (ArgumentException) { puuid = null; }

            if (string.IsNullOrWhiteSpace(puuid)) return ModifierJoueurResult.CompteRiotIntrouvable;
            autreCompte = puuid != player.PUUID;
            if (autreCompte && await _players.ExistsByPuuidAsync(puuid)) return ModifierJoueurResult.CompteRiotDejaPris;

            player.PUUID = puuid;
            player.RiotId = riotId;
        }
        player.Prenom = prenom;
        await _players.UpdateAsync(player);

        // Un échec de Riot ici garde les anciens rangs : « Actualiser » les relit.
        if (autreCompte)
        {
            // Le Peak était celui de l'autre compte.
            await UpdatePeakForPlayerAsync(playerId, null, null, null, 0);
            await RefreshRiotAsync(playerId, autreCompte: true);
        }
        return ModifierJoueurResult.Modifie;
    }

    public async Task<LinkResult> LinkUserToPlayerAsync(long discordId, int playerId) =>
        await _users.GetByDiscordIdAsync(discordId) is { } user
            ? await LinkPlayerAsync(discordId.ToString(), playerId, user.DiscordUsername, user.AvatarUrl)
            : LinkResult.UserNotFound;

    public async Task<bool> UnlinkUserFromPlayerAsync(long discordId, int playerId) =>
        await _users.GetByDiscordIdAsync(discordId) is { } user
        && user.PlayerId == playerId
        && await _players.UnlinkUserAsync(user.Id);

    public async Task<PeakResult> UpdatePeakAsync(string discordUserId, string? peakTier, int? peakDivision, string? peakSeason, int peakLp)
    {
        if (!SaisonValide(peakTier, peakSeason)) return PeakResult.InvalidSeason;

        var player = await GetPlayerByDiscordIdAsync(discordUserId);
        if (player == null) return PeakResult.PlayerNotFound;

        await _players.UpdatePeakAsync(player.Id, peakTier, peakDivision, peakSeason, peakLp);
        await _costs.ActualiserLePeakAsync(player.Id);
        return PeakResult.Updated;
    }

    public async Task<PeakResult> UpdatePeakForPlayerAsync(int playerId, string? peakTier, int? peakDivision, string? peakSeason, int peakLp)
    {
        if (!SaisonValide(peakTier, peakSeason)) return PeakResult.InvalidSeason;
        if (await _players.GetByIdAsync(playerId) is null) return PeakResult.PlayerNotFound;

        await _players.UpdatePeakAsync(playerId, peakTier, peakDivision, peakSeason, peakLp);
        await _costs.ActualiserLePeakAsync(playerId);
        return PeakResult.Updated;
    }

    /// <summary>Un peak porte toujours sa saison, de S24 à la saison courante ; l'effacer (sans tier) n'en demande pas.</summary>
    private bool SaisonValide(string? peakTier, string? peakSeason) =>
        peakTier is null || SaisonsDePeak.EstValide(peakSeason, _clock.GetUtcNow().Year);

    public async Task<PlayerDto?> GetPlayerByDiscordIdAsync(string discordUserId)
    {
        var discordIdLong = long.Parse(discordUserId);
        var user = await _users.GetByDiscordIdAsync(discordIdLong);
        if (user == null) return null;

        return await _players.GetByUserIdAsync(user.Id);
    }
    
    public async Task RefreshAllRanksAsync()
    {
        var players = await _players.GetAllAsync();

        foreach (var player in players)
        {
            if (string.IsNullOrWhiteSpace(player.Puuid)) continue;
            var echec = await TryRefreshRanksAsync(player);
            await TryRefreshPeakAsync(player.Id, relireOpgg: false, rangLu: echec is null);
        }
    }

    public async Task RefreshAllMainRolesAsync()
    {
        var players = await _players.GetAllAsync();

        foreach (var player in players)
        {
            if (string.IsNullOrWhiteSpace(player.Puuid)) continue;
            await TryRefreshMainRoleAsync(player);
        }
    }

    public Task<ResultatActualisationJoueur?> RefreshRiotAsync(int playerId) => RefreshRiotAsync(playerId, autreCompte: false);

    private async Task<ResultatActualisationJoueur?> RefreshRiotAsync(int playerId, bool autreCompte)
    {
        var player = await _players.GetDtoByIdAsync(playerId);
        if (player is null) return null;

        if (string.IsNullOrWhiteSpace(player.Puuid))
            return new ResultatActualisationJoueur(player.Id, player.Prenom, false, false, ["Aucun compte Riot connu pour ce joueur."]);

        var echecs = new List<string>();
        var rangs = await TryRefreshRanksAsync(player);
        await TryRefreshPeakAsync(playerId, relireOpgg: true, rangLu: rangs is null, autreCompte);

        // Une clé refusée l'est pour tous les appels : inutile de demander le rôle (jusqu'à 16 requêtes).
        // Un PUUID périmé non résolu le reste pour le rôle : même économie de requêtes.
        var role = rangs is { Cause: CauseEchecRiot.CleRefusee or CauseEchecRiot.PuuidPerime } ? rangs : await TryRefreshMainRoleAsync(player);
        if (rangs is not null && ReferenceEquals(role, rangs))
            echecs.Add($"Rangs et rôle principal : Riot n'a pas été interrogé pour le rôle, les anciens rangs et rôle sont conservés. Cause : {rangs.Texte}.");
        else
        {
            if (rangs is not null)
                echecs.Add($"Rangs : Riot n'a pas répondu, les anciens rangs sont conservés. Cause : {rangs.Texte}.");
            if (role is not null)
                echecs.Add($"Rôle principal : Riot n'a pas répondu, l'ancien rôle est conservé. Cause : {role.Texte}.");
        }
        return new ResultatActualisationJoueur(player.Id, player.Prenom, rangs is null, role is null, echecs,
            rangs?.Texte, role?.Texte, rangs?.Cause, role?.Cause, (rangs?.Bloque ?? false) || (role?.Bloque ?? false));
    }

    /// <summary>Relit les rangs SoloQ et Flex ; renvoie la cause de l'échec, ou null si tout s'est bien passé.</summary>
    private async Task<EchecRiotLisible?> TryRefreshRanksAsync(PlayerDto player)
    {
        try
        {
            var ranks = await AvecPuuidResoluAsync(player, _riot.GetRanksFromPuuidAsync);

            // Riot a répondu : une file absente de la réponse, c'est un joueur non classé dans
            // cette file. Si l'appel échoue, les derniers rangs connus restent.
            var (soloTier, soloDivision) = NormalizeRank(ranks.Solo);
            await _players.UpdateRankAsync(player.Id, soloTier, soloDivision, ranks.Solo?.LP);
            var (flexTier, flexDivision) = NormalizeRank(ranks.Flex);
            await _players.UpdateFlexRankAsync(player.Id, flexTier, flexDivision, ranks.Flex?.LP);
            await _costs.ActualiserLeRangAsync(player.Id);
            await RefreshIconeAsync(player);
            return null;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to refresh rank for player {PlayerId} ({PUUID})", player.Id, player.Puuid);
            return CauseLisible(ex);
        }
    }

    /// <summary>
    /// Relève le Peak avec ceux d'OP.GG et le rang actuel (ADR 0036). Un Peak récent n'est remplacé que par un meilleur ;
    /// un plus ancien, qui ne compte plus dans le cost d'un Joueur classé, l'est toujours. OP.GG est relu sur demande, ou
    /// tant que le Joueur n'a pas de Peak récent. Son échec ne compte pas comme un échec de Riot : la prochaine
    /// actualisation réessaie.
    /// De la première Game notée à la fin du placement, le Peak se relève sans toucher au cost : monter en SoloQ le
    /// relèverait sans jouer.
    /// </summary>
    /// <param name="rangLu">Faux si le rang enregistré ne vient pas d'être relu : il peut être celui d'un ancien Compte Riot.</param>
    /// <param name="autreCompte">Le Joueur vient de changer de Compte Riot : son Peak effacé est relu même en plein placement.</param>
    private async Task TryRefreshPeakAsync(int playerId, bool relireOpgg, bool rangLu, bool autreCompte = false)
    {
        try
        {
            if (await _players.GetDtoByIdAsync(playerId) is not { } player) return;
            var costFige = !autreCompte && await _players.GetByIdAsync(playerId) is { IsPlacement: true, CostDeDepart: not null };

            var maintenant = _clock.GetUtcNow();
            var actuel = SaisonsDePeak.EstRecente(player.PeakSeason, maintenant.Year)
                ? PeakDeSaison.Lire(player.PeakSeason, player.PeakTier, player.PeakDivision, player.PeakLp)
                : null;

            var candidats = new List<PeakDeSaison>();
            if (relireOpgg || actuel is null)
            {
                IReadOnlyList<PeakDeSaison>? peaks = null;
                try { peaks = await _opgg.GetPeaksSoloQAsync(player.RiotId); }
                catch (Exception ex) { _logger.LogWarning(ex, "OP.GG peaks unavailable for player {PlayerId}", playerId); }

                // Sans réponse, le rang actuel seul passerait pour le Peak et OP.GG ne serait plus relu.
                if (peaks is null && actuel is null) return;
                candidats.AddRange((peaks ?? []).Where(p => SaisonsDePeak.EstRecente(p.Saison, maintenant.Year)));
            }
            if (rangLu && PeakDeSaison.Lire(SaisonsDePeak.DuRangActuel(maintenant), player.RankTier, player.RankDivision, player.Lp) is { } rang)
                candidats.Add(rang);

            var meilleur = actuel;
            foreach (var candidat in candidats)
                if (meilleur is null || candidat.DepasseLe(meilleur)) meilleur = candidat;

            if (meilleur is null || meilleur == actuel) return;
            if (costFige)
                await _players.UpdatePeakAsync(playerId, meilleur.Tier, meilleur.Division, meilleur.Saison, meilleur.Lp);
            else
                await UpdatePeakForPlayerAsync(playerId, meilleur.Tier, meilleur.Division, meilleur.Saison, meilleur.Lp);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to refresh peak for player {PlayerId}", playerId);
        }
    }

    /// <summary>Relit l'icône du compte. Décorative : un échec de Riot garde l'ancienne et ne compte pas comme un échec des rangs.</summary>
    private async Task RefreshIconeAsync(PlayerDto player)
    {
        try { await _players.UpdateIconeRiotAsync(player.Id, await _riot.GetIconeAsync(player.Puuid!)); }
        catch (Exception ex) { _logger.LogWarning(ex, "Profile icon unavailable for player {PlayerId}", player.Id); }
    }

    /// <summary>
    /// Lit chez Riot avec le PUUID du joueur. Si Riot le refuse comme périmé (chiffré par une autre clé), il est
    /// résolu à nouveau depuis le RiotId de ce joueur seulement, enregistré, puis la lecture est reprise une fois.
    /// Sans résolution possible, l'exception <see cref="CauseEchecRiot.PuuidPerime"/> remonte et rien n'est modifié.
    /// </summary>
    private async Task<T> AvecPuuidResoluAsync<T>(PlayerDto player, Func<string, Task<T>> lecture)
    {
        try { return await lecture(player.Puuid!); }
        catch (RiotException ex) when (ex.Cause == CauseEchecRiot.PuuidPerime)
        {
            player.Puuid = await ResoudreLePuuidAsync(player, ex);
            return await lecture(player.Puuid);
        }
    }

    private async Task<string> ResoudreLePuuidAsync(PlayerDto player, RiotException perime)
    {
        string? nouveau;
        try { nouveau = await _riot.GetPuuidFromRiotIdAsync(player.RiotId); }
        catch (ArgumentException) { nouveau = null; }

        if (string.IsNullOrWhiteSpace(nouveau))
            throw new RiotException(CauseEchecRiot.PuuidPerime, perime.Statut,
                detail: $"Riot ID {player.RiotId} introuvable chez Riot (404), anciennes données conservées");

        // Un PUUID déjà porté par un autre joueur ne doit jamais être attribué à celui-ci.
        if (nouveau != player.Puuid && await _players.ExistsByPuuidAsync(nouveau))
            throw new RiotException(CauseEchecRiot.PuuidPerime, perime.Statut,
                detail: $"le PUUID de {player.RiotId} appartient déjà à un autre joueur, rien n'est modifié");

        await _players.UpdatePuuidAsync(player.Id, nouveau);
        _logger.LogWarning("PUUID of player {PlayerId} resolved again from its Riot ID", player.Id);
        return nouveau;
    }

    private static EchecRiotLisible CauseLisible(Exception ex) =>
        ex is RiotException riot
            ? new EchecRiotLisible(riot.Message, riot.Cause, riot.Bloque)
            : new EchecRiotLisible("erreur inattendue", null, false);

    /// <summary>
    /// Recalcule le rôle principal et le champion de SoloQ ; renvoie la cause de l'échec, ou null. Sur un échec de Riot, l'ancien
    /// rôle est conservé ; une réponse sans match donne « aucun » (null).
    /// </summary>
    private async Task<EchecRiotLisible?> TryRefreshMainRoleAsync(PlayerDto player)
    {
        try
        {
            var profil = await AvecPuuidResoluAsync(player, _riot.GetProfilSoloQAsync);
            // Riot a répondu sans match : plus de rôle. Une erreur passe par le catch et garde l'ancien.
            await _players.UpdateProfilSoloQAsync(player.Id, profil);
            return null;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to refresh main role for player {PlayerId} ({PUUID})", player.Id, player.Puuid);
            return CauseLisible(ex);
        }
    }

    /// <summary>Tier en majuscules ; pas de division à partir de Master.</summary>
    private static (string? Tier, int? Division) NormalizeRank(RiotRankDto? rank)
    {
        var tier = rank?.Tier?.ToUpper();
        int? division = rank != null && tier is not ("MASTER" or "GRANDMASTER" or "CHALLENGER")
            ? ParseDivision(rank.Division)
            : null;
        return (tier, division);
    }

    private static int ParseDivision(string division) => division switch
    {
        "I" => 1, "II" => 2, "III" => 3, "IV" => 4, _ => 0
    };
}
using Microsoft.Extensions.Options;
using Shameless.Application.Bot;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Application.Services;

/// <summary>
/// Les liens d'accès d'une Série (ADR 0010). L'organisateur connecté les lit, renouvelle un Lien
/// capitaine. Le Lien spectateur est disponible dès la création de la Série (ADR 0017).
/// <see cref="ResoudreAsync"/> traduit un lien en l'accès qu'il donne, sans session : c'est par là que
/// passent les commandes et lectures ouvertes aux liens.
/// </summary>
public sealed class LiensAccesService
{
    private readonly IBestOfSeriesRepository _series;
    private readonly IEvenementBotRepository _evenements;
    private readonly BotOptions _bot;
    private readonly TimeProvider _clock;

    public LiensAccesService(IBestOfSeriesRepository series, IEvenementBotRepository evenements, IOptions<BotOptions> bot, TimeProvider clock)
    {
        _series = series;
        _evenements = evenements;
        _bot = bot.Value;
        _clock = clock;
    }

    /// <summary>La Série, ses liens et l'état de leurs DM, pour l'organisateur.</summary>
    public async Task<CommandResult<LiensDeSerie>> GetAsync(int seriesId)
    {
        var series = await _series.GetWithLiensAsync(seriesId);
        return series == null
            ? CommandResult<LiensDeSerie>.NotFound("Cette Série n'existe pas.")
            : CommandResult<LiensDeSerie>.Ok(await AvecDmAsync(series));
    }

    /// <summary>Remplace le Lien capitaine de l'Équipe : l'ancien ne donne plus accès à rien.</summary>
    public async Task<CommandResult<LiensDeSerie>> RenouvelerLienCapitaineAsync(int seriesId, string equipe)
    {
        if (!Equipes.IsValid(equipe))
            return CommandResult<LiensDeSerie>.Invalid(EquipeInconnue);

        var series = await _series.GetWithLiensAsync(seriesId);
        if (series == null)
            return CommandResult<LiensDeSerie>.NotFound("Cette Série n'existe pas.");

        series.LienCapitaine(equipe).Renouveler();
        series.Touch();
        return await _series.TrySaveChangesAsync()
            ? CommandResult<LiensDeSerie>.Ok(await AvecDmAsync(series))
            : CommandResult<LiensDeSerie>.Conflict(ModifieeEntreTemps);
    }

    /// <summary>
    /// Le bot rend compte du DM du Lien capitaine de l'Équipe : parti (<paramref name="raisonDeLEchec"/> null), ou
    /// non (compte Discord non lié, DM fermé…). L'organisateur le voit sur l'Écran de préparation.
    /// </summary>
    /// <remarks>
    /// La Série n'est pas marquée modifiée : le bot ne répète pas un compte rendu refusé en 409, une commande
    /// simultanée ne doit donc pas le faire perdre.
    /// </remarks>
    public async Task<CommandResult<BestOfSeries>> RendreCompteDuDmAsync(int seriesId, string equipe, string? raisonDeLEchec)
    {
        if (!Equipes.IsValid(equipe))
            return CommandResult<BestOfSeries>.Invalid(EquipeInconnue);
        if (raisonDeLEchec != null && !LienAcces.RaisonsEchecDm.Contains(raisonDeLEchec))
            return CommandResult<BestOfSeries>.Invalid(
                $"La raison d'un échec de DM est {string.Join(", ", LienAcces.RaisonsEchecDm)}.");

        var series = await _series.GetWithLiensAsync(seriesId);
        if (series == null)
            return CommandResult<BestOfSeries>.NotFound("Cette Série n'existe pas.");
        if (series.CapitaineOf(equipe) is not { } capitaine)
            return CommandResult<BestOfSeries>.Conflict("Cette Équipe n'a pas de Capitaine : aucun DM ne le concerne.");

        var lien = series.LienCapitaine(equipe);
        if (raisonDeLEchec == null) lien.DmEnvoyeLe = _clock.GetUtcNow().UtcDateTime;
        else lien.SignalerEchecDm(raisonDeLEchec, capitaine, _clock.GetUtcNow().UtcDateTime);
        return await _series.TrySaveChangesAsync()
            ? CommandResult<BestOfSeries>.Ok(series)
            : CommandResult<BestOfSeries>.Conflict(ModifieeEntreTemps);
    }

    /// <summary>L'état du « prêt » du lien : celui du Capitaine et de son adversaire, rien pour un Lien spectateur.</summary>
    public async Task<EtatDuPret> EtatDuPretAsync(string secret)
    {
        var lien = await _series.GetLienAsync(secret);
        if (lien is not { Portee: PorteeLien.Capitaine, Equipe: { } equipe }) return EtatDuPret.Aucun;

        var series = await _series.GetWithGamesAsync(lien.SeriesId);
        return series == null ? EtatDuPret.Aucun : EtatDuPret.De(series, equipe);
    }

    /// <summary>
    /// L'accès que donne ce lien, ou null s'il n'en donne aucun : lien inconnu ou renouvelé.
    /// </summary>
    public async Task<AccesParLien?> ResoudreAsync(string secret)
    {
        if (string.IsNullOrEmpty(secret)) return null;
        var lien = await _series.GetLienAsync(secret);
        return lien == null ? null : lien.Series.AccesPar(lien);
    }

    /// <summary>
    /// Le Capitaine ouvre son lien : sa première ouverture est mémorisée (ADR 0017), les suivantes ne
    /// changent rien. Le Lien spectateur ne fait rejoindre personne.
    /// </summary>
    public async Task MarquerRejointAsync(string secret)
    {
        var lien = await _series.GetLienAsync(secret);
        if (lien is not { Portee: PorteeLien.Capitaine, RejointLe: null }) return;

        lien.Rejoindre(_clock.GetUtcNow().UtcDateTime);
        await _series.TrySaveChangesAsync();
    }

    private async Task<LiensDeSerie> AvecDmAsync(BestOfSeries series)
    {
        var evenements = await _evenements.GetLiensCapitaineAsync(series.Id);
        return new LiensDeSerie(series, Dm(Equipes.A), Dm(Equipes.B));

        EtatDuDm Dm(string equipe) =>
            EtatDuDm.De(series, equipe, evenements.SingleOrDefault(e => e.Equipe == equipe), _bot.WebhooksActifs);
    }

    private const string EquipeInconnue = "Un Lien capitaine est celui de l'Équipe A ou de l'Équipe B.";
    private const string ModifieeEntreTemps =
        "Cette Série vient d'être modifiée par une autre commande : rechargez-la et réessayez.";
}

/// <summary>Une Série avec ses liens, et où en est le DM de chaque Lien capitaine.</summary>
public sealed record LiensDeSerie(BestOfSeries Series, EtatDuDm DmA, EtatDuDm DmB);

using Shameless.Application.Bot;
using Shameless.Application.Entities;
using Shameless.Application.Services;

namespace Shameless.Api.Models.Responses.Series;

/// <summary>
/// Les liens d'accès d'une Série, pour l'organisateur : un Lien capitaine par Équipe et le Lien
/// spectateur, disponible dès la création de la Série. <c>DmA</c> et <c>DmB</c> disent où en
/// est le DM du bot au Capitaine de l'Équipe : sauf <c>en_cours</c> et <c>envoye</c>, le lien est à envoyer à la main.
/// </summary>
public sealed record LiensSerieResponse(
    int SeriesId,
    string LienCapitaineA,
    string LienCapitaineB,
    string LienSpectateur,
    DmResponse DmA,
    DmResponse DmB,
    DateTime? CapitaineARejointLe,
    DateTime? CapitaineBRejointLe,
    DateTime? CapitaineAPretLe,
    DateTime? CapitaineBPretLe)
{
    public static LiensSerieResponse From(LiensDeSerie liens) => From(liens.Series, liens.DmA, liens.DmB);

    private static LiensSerieResponse From(BestOfSeries series, EtatDuDm dmA, EtatDuDm dmB) => new(
        SeriesId: series.Id,
        LienCapitaineA: series.LienCapitaine(Equipes.A).Secret,
        LienCapitaineB: series.LienCapitaine(Equipes.B).Secret,
        LienSpectateur: series.LienSpectateur.Secret,
        DmA: new DmResponse(dmA.Etat, dmA.Capitaine),
        DmB: new DmResponse(dmB.Etat, dmB.Capitaine),
        CapitaineARejointLe: series.LienCapitaine(Equipes.A).RejointLe,
        CapitaineBRejointLe: series.LienCapitaine(Equipes.B).RejointLe,
        CapitaineAPretLe: series.LienCapitaine(Equipes.A).PretLe,
        CapitaineBPretLe: series.LienCapitaine(Equipes.B).PretLe);
}

/// <summary>
/// Le DM d'un Lien capitaine. <c>Etat</c> : <c>en_cours</c>, <c>envoye</c>, <c>compte_non_lie</c>, <c>dm_ferme</c>,
/// <c>bot_injoignable</c>, <c>aucun_bot</c>, <c>autre</c>, <c>lien_renouvele</c> ou <c>sans_capitaine</c>.
/// <c>Capitaine</c> : le prénom du Capitaine, null s'il n'y en a pas.
/// </summary>
public sealed record DmResponse(string Etat, string? Capitaine);

/// <summary>
/// Ce que donne un lien : sa Série, sa portée et, pour un Lien capitaine, son Équipe ("A" | "B"), avec
/// l'état du « prêt » : celui du Capitaine (<c>Pret</c>) et celui de son adversaire (<c>AdversairePret</c>),
/// faux pour un Lien spectateur. <c>PretPossible</c> : la Série est en cours et aucune Draft de champions
/// n'est ouverte sur une game en attente, donc le Capitaine peut se déclarer prêt pour la prochaine game.
/// </summary>
public sealed record AccesParLienResponse(int SeriesId, PorteeLien Portee, string? Equipe, bool Pret, bool AdversairePret, bool PretPossible)
{
    public static AccesParLienResponse From(AccesParLien acces, EtatDuPret pret) =>
        new(acces.SeriesId, acces.Portee, acces.Equipe, pret.Pret, pret.AdversairePret, pret.PretPossible);
}

using Shameless.Application.Entities;
using Shameless.Application.Stats;

namespace Shameless.Tests.Unit;

/// <summary>Le Hall des MVP : les plus titrés d'abord, les ex æquo au même rang.</summary>
public class HallDesMvpTests
{
    [Fact]
    public void Les_ex_aequo_partagent_le_rang_et_le_suivant_est_saute()
    {
        Player[] joueurs = [new() { Id = 1, Prenom = "Zed" }, new() { Id = 2, Prenom = "Ana" }, new() { Id = 3, Prenom = "Bob" }];

        var hall = HallDesMvp.Classer(joueurs, new Dictionary<int, int> { [1] = 3, [2] = 3, [3] = 1 });

        Assert.Equal([(1, "Ana", 3), (1, "Zed", 3), (3, "Bob", 1)], hall.Joueurs.Select(l => (l.Rang, l.Prenom, l.Mvp)));
    }

    [Fact]
    public void Sans_aucun_mvp_le_hall_est_vide() => Assert.Empty(HallDesMvp.Classer([], new Dictionary<int, int>()).Joueurs);
}

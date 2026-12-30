using Shameless.Application.Entities;

namespace Shameless.Tests.Unit;

/// <summary>Postgres rend les lignes modifiées dans un autre ordre : une Équipe garde le sien, quel que soit celui de la base.</summary>
public class OrdreDesEquipesTests
{
    private static readonly int[] OrdreDeLaBase = [3, 1, 5, 2, 4];

    [Fact]
    public void Les_joueurs_d_une_serie_gardent_leur_ordre()
    {
        var serie = new BestOfSeries { Players = OrdreDeLaBase.Select(id => new SeriesPlayer { Id = id, Equipe = Equipes.A }).ToList() };

        Assert.Equal([1, 2, 3, 4, 5], serie.PlayersOf(Equipes.A).Select(p => p.Id));
    }

    [Fact]
    public void Les_participants_d_une_game_gardent_leur_ordre()
    {
        var game = new CustomGame();
        var side = game.EquipeOn(Sides.Blue) == Equipes.A ? Sides.Blue : Sides.Red;
        game.Participants = OrdreDeLaBase.Select(id => new CustomGameParticipant { Id = id, Side = side }).ToList();

        Assert.Equal([1, 2, 3, 4, 5], game.ParticipantsOf(Equipes.A).Select(p => p.Id));
    }
}

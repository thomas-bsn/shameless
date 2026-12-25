using Shameless.Application.Entities;
using Shameless.Application.Joueurs;

namespace Shameless.Tests.Unit;

/// <summary>Les trois champions qui représentent un Joueur : ses meilleures notes moyennes, puis ses plus joués.</summary>
public class MeilleursChampionsTests
{
    private static CustomGame Game(string champion, int? note, int playerId = 1)
    {
        var game = new CustomGame { Status = GameStatuses.Completed };
        game.Participants.Add(new CustomGameParticipant
        {
            PlayerId = playerId, Side = "blue", ChampionId = champion, CustomGame = game, Player = new Player { Id = playerId },
            Corrections = note is { } n ? [new CorrectionDeStat { Champ = ChampCorrigeable.Note, Valeur = n.ToString() }] : []
        });
        return game;
    }

    private static IEnumerable<CustomGame> Games(string champion, params int?[] notes) => notes.Select(n => Game(champion, n));

    [Fact]
    public void Les_meilleures_notes_moyennes_sur_trois_games_passent_devant_puis_les_plus_joues()
    {
        var champions = MeilleursChampions.ParJoueur([
            .. Games("Garen", 50, 50, 50, 50, 50),
            .. Games("Ahri", 80, 70, 60),
            .. Games("Zed", 99, 99), // trop peu de games pour sa note
            .. Games("Jinx", null, null, null, null), // jamais notée
            Game("Teemo", 10, playerId: 2),
        ]);

        Assert.Equal(["Ahri", "Garen", "Jinx"], champions[1]);
        Assert.Equal(["Teemo"], champions[2]);
    }

    [Fact]
    public void Au_plus_trois_champions_les_mieux_notes_d_abord()
    {
        var champions = MeilleursChampions.ParJoueur([
            .. Games("Garen", 50, 50, 50, 50), .. Games("Ahri", 60, 60, 60), .. Games("Zed", 70, 70, 70), .. Games("Jinx", 80, 80, 80),
        ]);

        Assert.Equal(["Jinx", "Zed", "Ahri"], champions[1]);
    }
}

using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Shameless.Application;
using Shameless.Application.BackgroundJobs;
using Shameless.Application.Bot;
using Shameless.Application.Clips;
using Shameless.Application.Entities;
using Shameless.Application.Interfaces;
using Shameless.Application.Riot;
using Shameless.Application.Services;
using Shameless.Application.Votes;

namespace Shameless.Tests.Unit;

/// <summary>Deux changements simultanés : ce qui reste en service est ce qui reste en base.</summary>
public class ReglagesSimultanesTests
{
    /// <summary>Lance le premier jusqu'à sa pause, puis le second, puis libère le premier.</summary>
    private static async Task CroiserAsync(Pause pause, Func<Task> premier, Func<Task> second)
    {
        var a = premier();
        await pause.Atteinte.Task;
        var b = second();
        await Task.WhenAny(b, Task.Delay(200, TestContext.Current.CancellationToken));
        pause.Reprise.SetResult();
        await Task.WhenAll(a, b);
    }

    [Fact]
    public async Task Deux_enregistrements_de_reglages()
    {
        var votes = Options.Create(new VotesOptions());
        var enService = new ReglagesEnService(Options.Create(new RiotApiOptions()), Options.Create(new RefreshRanksJobOptions()),
            Options.Create(new FermetureAutomatiqueSoireeOptions()), votes, Options.Create(new ClipsOptions()), Options.Create(new InstanceOptions()));
        var base_ = new ReglagesEnMemoire();
        ReglagesInstanceService Service() => new(base_, enService, null!, new EphemeralDataProtectionProvider(), NullLogger<ReglagesInstanceService>.Instance);
        Task Voter(int minutes) => Service().ModifierAsync(new ReglagesVoulus(null, null, null, minutes, null, null, null, null, null));

        await CroiserAsync(base_.Pause, () => Voter(5), () => Voter(7));

        Assert.Equal(7, base_.DureeDuVote);
        Assert.Equal(TimeSpan.FromMinutes(7), votes.Value.Duree);
    }

    [Fact]
    public async Task Un_echange_et_un_delier()
    {
        var reglages = new ReglagesDuBot(Options.Create(new BotOptions()));
        var base_ = new LiaisonEnMemoire();
        LiaisonBotService Service() => new(base_, reglages, new EphemeralDataProtectionProvider(), TimeProvider.System, NullLogger<LiaisonBotService>.Instance);

        await CroiserAsync(base_.Pause, () => Service().EchangerAsync("code", "https://uchuu.example"), () => Service().DelierAsync());

        Assert.False(base_.Liee);
        Assert.Equal(SourceDeLaLiaison.Aucune, reglages.Source);
    }

    private sealed class Pause
    {
        private int _passages;
        public TaskCompletionSource Atteinte { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource Reprise { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        /// <summary>Seul le premier passage attend.</summary>
        public async Task PasserAsync()
        {
            if (Interlocked.Increment(ref _passages) > 1) return;
            Atteinte.SetResult();
            await Reprise.Task;
        }
    }

    private sealed class ReglagesEnMemoire : IReglagesInstanceRepository
    {
        private readonly ReglagesInstance _ligne = new();
        public Pause Pause { get; } = new();
        public int? DureeDuVote => _ligne.DureeDuVoteMinutes;

        public async Task<ReglagesInstance> GetAsync()
        {
            var lue = new ReglagesInstance { DureeDuVoteMinutes = _ligne.DureeDuVoteMinutes };
            await Pause.PasserAsync();
            return lue;
        }

        public Task ModifierAsync(Action<ReglagesInstance> modifier)
        {
            modifier(_ligne);
            return Task.CompletedTask;
        }
    }

    private sealed class LiaisonEnMemoire : ILiaisonBotRepository
    {
        public Pause Pause { get; } = new();
        public bool Liee { get; private set; }

        public Task<LiaisonBot> GetAsync() => Task.FromResult(new LiaisonBot());
        public Task EnregistrerCodeAsync(string empreinte, DateTime expireLe) => Task.CompletedTask;

        public async Task<bool> TryLierAsync(string empreinte, DateTime maintenant, string botUrl, string secrets)
        {
            Liee = true;
            await Pause.PasserAsync();
            return true;
        }

        public Task DelierAsync()
        {
            Liee = false;
            return Task.CompletedTask;
        }
    }
}

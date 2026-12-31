using Shameless.Api.Auth;
using Shameless.Api.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Options;
using Shameless.Application.Interfaces;
using Shameless.Application.Riot;
using Shameless.Infrastructure.Options;
using Shameless.Infrastructure.Integrations.Riot;
using Shameless.Infrastructure.Integrations.Discord;
using Shameless.Infrastructure.Integrations.DataDragon;
using Shameless.Infrastructure.Integrations.Bot;
using Shameless.Infrastructure.Integrations.Opgg;
using Shameless.Application.Bot;
using Polly;
using Polly.Extensions.Http;

namespace Shameless.Api.Extensions;

public static class AuthenticationExtensions
{
    public const string DefaultScheme = "Shameless";

    /// <summary>
    /// Session par cookie posé à la fin du login Discord. Le scheme par défaut est un
    /// sélecteur : un futur jeton révocable (Companion, bot) s'y branchera sans refonte.
    /// </summary>
    public static IServiceCollection AddSessionAuthentication(this IServiceCollection services, IConfiguration configuration)
    {
        // Les clés qui chiffrent le cookie doivent survivre aux redémarrages du conteneur.
        var keysPath = configuration["DataProtection:KeysPath"];
        if (!string.IsNullOrWhiteSpace(keysPath))
            services.AddDataProtection()
                .SetApplicationName("Shameless")
                .PersistKeysToFileSystem(new DirectoryInfo(keysPath));

        services.AddAuthentication(DefaultScheme)
            .AddPolicyScheme(DefaultScheme, DefaultScheme, options =>
            {
                options.ForwardDefaultSelector = _ => CookieAuthenticationDefaults.AuthenticationScheme;
            })
            .AddCookie();

        services.AddOptions<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme)
            .Configure<IOptions<AuthOptions>>((options, auth) =>
            {
                options.Cookie.Name = "shameless_session";
                options.Cookie.HttpOnly = true;
                options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
                options.Cookie.SameSite = SameSiteMode.Lax;
                options.ExpireTimeSpan = TimeSpan.FromDays(auth.Value.SessionLifetimeDays);
                options.SlidingExpiration = true;
                options.Events.OnRedirectToLogin = context =>
                {
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    return Task.CompletedTask;
                };
                options.Events.OnRedirectToAccessDenied = context =>
                {
                    context.Response.StatusCode = StatusCodes.Status403Forbidden;
                    return Task.CompletedTask;
                };
            });

        services.AddScoped<IAuthorizationHandler, AdminHandler>();
        services.AddScoped<IAuthorizationHandler, LectureHandler>();
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
            .AddPolicy(Policies.Lecture, policy => policy.AddRequirements(new LectureRequirement()))
            .AddPolicy(Policies.Admin, policy => policy.RequireAuthenticatedUser().AddRequirements(new AdminRequirement()))
            .AddPolicy(Policies.Superadmin, policy => policy.RequireAuthenticatedUser().AddRequirements(new AdminRequirement(SuperadminSeulement: true)));

        return services;
    }

    public static IServiceCollection AddHttpClients(this IServiceCollection services)
    {
        services.AddHttpClient<IRiotService, RiotService>((sp, client) =>
            {
                var riot = sp.GetRequiredService<IOptions<RiotApiOptions>>().Value;
                client.BaseAddress = new Uri(riot.BaseUrl);
                client.Timeout = TimeSpan.FromSeconds(riot.TimeoutSeconds);
                if (!string.IsNullOrWhiteSpace(riot.ApiKey))
                    client.DefaultRequestHeaders.Add("X-Riot-Token", riot.ApiKey);
            })
            .AddPolicyHandler(RiotHttpPolicies.Retry())
            .AddPolicyHandler(RiotHttpPolicies.CircuitBreaker());

        // OP.GG : les peaks. Pas de reprise, l'actualisation suivante relit ; en panne, on cesse vite de l'attendre.
        services.AddHttpClient<IPeaksOpgg, PeaksOpggService>(client => client.Timeout = TimeSpan.FromSeconds(10))
            .AddPolicyHandler(HttpPolicyExtensions.HandleTransientHttpError()
                .Or<OperationCanceledException>()
                .CircuitBreakerAsync(3, TimeSpan.FromMinutes(5)));

        services.AddHttpClient<IDiscordOAuthClient, DiscordOAuthClient>((sp, client) =>
            {
                var discord = sp.GetRequiredService<IOptions<DiscordOAuthOptions>>().Value;
                client.BaseAddress = new Uri(discord.BaseUrl);
            })
            .AddPolicyHandler(GetRetryPolicy());

        // Data Dragon : données statiques publiques, sans clé Riot. Le catalogue est gardé en mémoire (singleton).
        services.AddHttpClient(DataDragonChampionCatalog.HttpClientName,
                client => client.BaseAddress = DataDragonChampionCatalog.BaseAddress)
            .AddPolicyHandler(GetRetryPolicy());
        // OP.GG : les voies des champions. Sa panne ne casse pas le catalogue.
        services.AddHttpClient(DataDragonChampionCatalog.OpggHttpClientName,
                client =>
                {
                    client.BaseAddress = DataDragonChampionCatalog.OpggBaseAddress;
                    client.Timeout = TimeSpan.FromSeconds(15);
                })
            .AddPolicyHandler(GetRetryPolicy());
        services.AddSingleton<IChampionCatalog, DataDragonChampionCatalog>();
        services.AddSingleton<ICatalogueDeJeu, DataDragonCatalogueDeJeu>();

        // Bot Discord : pas de retry ici, les webhooks sont retentés par leur job de publication.
        services.AddHttpClient<IBotDiscord, BotDiscordClient>((sp, client) =>
            client.Timeout = sp.GetRequiredService<IOptions<BotOptions>>().Value.Timeout);

        return services;
    }
    
    private static IAsyncPolicy<HttpResponseMessage> GetRetryPolicy()
    {
        return HttpPolicyExtensions
            .HandleTransientHttpError() // 5xx + 408
            .OrResult(msg => msg.StatusCode == System.Net.HttpStatusCode.TooManyRequests) // 429
            .WaitAndRetryAsync(
                retryCount: 3,
                sleepDurationProvider: retryAttempt => TimeSpan.FromSeconds(Math.Pow(2, retryAttempt)), // 2s, 4s, 8s
                onRetry: (outcome, timespan, retryAttempt, context) =>
                {
                    Console.WriteLine($"Retry {retryAttempt} after {timespan.TotalSeconds}s due to {outcome.Result?.StatusCode}");
                }
            );
    }
}
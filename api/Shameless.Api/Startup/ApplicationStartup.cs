namespace Shameless.Api.Startup;

public static class ApplicationStartup
{
    public static WebApplication ConfigureApplication(this WebApplication app)
    {
        // Hors développement : ProblemDetails générique, sans stack trace.
        if (!app.Environment.IsDevelopment())
            app.UseExceptionHandler(new ExceptionHandlerOptions
            {
                // Un corps refusé par Kestrel (trop lourd : 413) est l'erreur du client, pas une 500.
                StatusCodeSelector = e => e is BadHttpRequestException refus ? refus.StatusCode : StatusCodes.Status500InternalServerError
            });
        app.UseStatusCodePages();

        app.UseAuthentication();
        app.UseAuthorization();
        app.MapControllers();
        app.MapHealth();

        if (app.Environment.IsDevelopment())
            app.MapOpenApi().AllowAnonymous();

        return app;
    }
}
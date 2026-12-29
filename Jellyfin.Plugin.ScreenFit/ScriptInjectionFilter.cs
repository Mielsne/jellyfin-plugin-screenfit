using System;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;

namespace Jellyfin.Plugin.ScreenFit;

/// <summary>
/// Puts <see cref="ScriptInjectionMiddleware"/> in front of the server's own pipeline.
/// </summary>
public class ScriptInjectionFilter : IStartupFilter
{
    /// <inheritdoc />
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
        => app =>
        {
            app.UseMiddleware<ScriptInjectionMiddleware>();
            next(app);
        };
}

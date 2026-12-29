using System.Text.Json;
using Jellyfin.Plugin.ScreenFit.Configuration;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.ScreenFit.Api;

/// <summary>
/// Serves the player script and its settings. Both are needed before sign-in and hold nothing private.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("ScreenFit")]
public class ScreenFitController : ControllerBase
{
    /// <summary>
    /// Gets the player script.
    /// </summary>
    /// <returns>JavaScript.</returns>
    [HttpGet("ClientScript")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetClientScript()
    {
        // The page asks for this with the plugin version in the URL; "no-cache" also covers rebuilt test versions.
        Response.Headers.CacheControl = "no-cache";
        var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.ScreenFit.screenfit.js");
        return stream is null ? NotFound() : File(stream, "application/javascript; charset=utf-8");
    }

    /// <summary>
    /// Gets the settings the player needs.
    /// </summary>
    /// <returns>JSON.</returns>
    [HttpGet("ClientConfig")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetClientConfig()
    {
        var config = Plugin.Instance?.Configuration ?? new PluginConfiguration();
        Response.Headers.CacheControl = "no-store";

        // Serialized here so the property names do not depend on the server's JSON settings.
        var json = JsonSerializer.Serialize(new
        {
            aspectRatios = config.AspectRatios,
            cropRatios = config.MonitorRatios
        });
        return Content(json, "application/json");
    }
}

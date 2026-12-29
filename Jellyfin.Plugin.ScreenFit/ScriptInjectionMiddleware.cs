using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Net.Http.Headers;

namespace Jellyfin.Plugin.ScreenFit;

/// <summary>
/// Adds the player script to the web client's index page while it is being served.
/// The files of the web client on disk are never changed.
/// </summary>
public class ScriptInjectionMiddleware
{
    private const string Marker = "ScreenFit/ClientScript";

    private static readonly string _scriptTag =
        $"<script defer src=\"../{Marker}?v={typeof(Plugin).Assembly.GetName().Version}\"></script>";

    private readonly RequestDelegate _next;
    private readonly ILogger<ScriptInjectionMiddleware> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="ScriptInjectionMiddleware"/> class.
    /// </summary>
    /// <param name="next">Next step in the pipeline.</param>
    /// <param name="logger">Logger.</param>
    public ScriptInjectionMiddleware(RequestDelegate next, ILogger<ScriptInjectionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    /// <summary>
    /// Handles a request.
    /// </summary>
    /// <param name="context">Request context.</param>
    /// <returns>A task.</returns>
    public Task InvokeAsync(HttpContext context)
        => IsIndexPage(context.Request) ? ServeIndexAsync(context) : _next(context);

    private static bool IsIndexPage(HttpRequest request)
    {
        // EndsWith instead of an exact match, because a base URL can come first (/jellyfin/web/).
        var path = request.Path.Value;
        return HttpMethods.IsGet(request.Method)
            && path is not null
            && (path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
                || path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase));
    }

    private async Task ServeIndexAsync(HttpContext context)
    {
        // Ask for the full, uncompressed page. Without this the server could answer with a
        // compressed body, or with "304 Not Modified" for a copy cached before the plugin existed.
        var requestHeaders = context.Request.Headers;
        requestHeaders.Remove(HeaderNames.AcceptEncoding);
        requestHeaders.Remove(HeaderNames.IfNoneMatch);
        requestHeaders.Remove(HeaderNames.IfModifiedSince);
        requestHeaders.Remove(HeaderNames.Range);

        var response = context.Response;
        var originalBody = response.Body;
        using var buffer = new MemoryStream();
        response.Body = buffer;

        try
        {
            await _next(context).ConfigureAwait(false);
        }
        finally
        {
            response.Body = originalBody;
        }

        var body = buffer.ToArray();
        if (IsPlainHtml(response))
        {
            body = Inject(body);
            response.ContentLength = body.Length;

            // These describe the file on disk, not the page that is sent.
            response.Headers.Remove(HeaderNames.ETag);
            response.Headers.Remove(HeaderNames.LastModified);
            response.Headers.Remove(HeaderNames.AcceptRanges);
        }

        if (body.Length > 0)
        {
            await originalBody.WriteAsync(body, context.RequestAborted).ConfigureAwait(false);
        }
    }

    private static bool IsPlainHtml(HttpResponse response)
        => response.StatusCode == StatusCodes.Status200OK
            && response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) == true
            && !response.Headers.ContainsKey(HeaderNames.ContentEncoding);

    private byte[] Inject(byte[] page)
    {
        var html = Encoding.UTF8.GetString(page);
        if (html.Contains(Marker, StringComparison.Ordinal))
        {
            return page;
        }

        var position = html.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);
        if (position < 0)
        {
            _logger.LogWarning("No </body> tag found in the web client's index page, so the player button is not available");
            return page;
        }

        return Encoding.UTF8.GetBytes(html.Insert(position, _scriptTag));
    }
}

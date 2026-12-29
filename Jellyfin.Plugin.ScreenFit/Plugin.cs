using System;
using System.Collections.Generic;
using Jellyfin.Plugin.ScreenFit.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.ScreenFit;

/// <summary>
/// Plugin entry point.
/// </summary>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    /// <summary>
    /// Initializes a new instance of the <see cref="Plugin"/> class.
    /// </summary>
    /// <param name="applicationPaths">Server paths.</param>
    /// <param name="xmlSerializer">Serializer for the configuration file.</param>
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    /// <summary>
    /// Gets the running plugin instance.
    /// </summary>
    public static Plugin? Instance { get; private set; }

    /// <inheritdoc />
    public override string Name => "Screen Fit";

    /// <inheritdoc />
    public override string Description => "Set a specific aspect ratio and crop video in the web player.";

    /// <inheritdoc />
    public override Guid Id => new("9d46f125-3f80-43df-ad9b-8360e99871dc");

    /// <inheritdoc />
    public IEnumerable<PluginPageInfo> GetPages()
    {
        yield return new PluginPageInfo
        {
            Name = "ScreenFit",
            DisplayName = Name,
            EmbeddedResourcePath = "Jellyfin.Plugin.ScreenFit.configPage.html"
        };
    }
}

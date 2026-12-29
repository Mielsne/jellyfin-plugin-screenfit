using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.ScreenFit.Configuration;

/// <summary>
/// Server-wide plugin settings.
/// </summary>
public class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>
    /// Gets or sets the aspect ratios offered in the player, separated by commas.
    /// </summary>
    public string AspectRatios { get; set; } = "4:3, 16:9, 16:10, 1.85:1, 2:1, 2.35:1, 2.39:1, 21:9";

    /// <summary>
    /// Gets or sets the monitor shapes offered for cropping, separated by commas.
    /// </summary>
    /// <remarks>Was CropRatios in 1.0. The new name stops that version's saved list from replacing this default.</remarks>
    public string MonitorRatios { get; set; } = "1:1, 5:4, 4:3, 3:2, 16:10, 16:9, 21:9, 32:10, 32:9";
}

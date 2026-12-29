# Screen Fit for Jellyfin

Adds a button to the Jellyfin web player, next to the settings gear.

- **Aspect ratio**: Jellyfin's own Auto, Zoom and Stretch, plus specific ratios such as 4:3, 16:9 and 2.39:1. Use a specific ratio when a video looks stretched or squashed. The Aspect Ratio entry in the settings gear is hidden, because its choices are here now.
- **Crop**: cuts the edges evenly until the picture has the shape of a monitor: 1:1, 5:4, 4:3, 3:2, 16:10, 16:9, 21:9, 32:10 or 32:9. Use it to remove black bars that are part of the video.

Both can be used together: the aspect ratio sets the shape of the whole frame, then the crop cuts from it.
A crop within 3% of the shape of the player area fills it exactly. Monitors sold as 21:9 are really 2.37 or 2.39, so a strict 21:9 crop would leave thin bars.
Every video starts with the aspect ratio on Auto and the crop off. Nothing is saved.
The change happens in the browser. The stream stays the same, so the server does not transcode for it.

## Requirements

Jellyfin server 12.0 or newer. Jellyfin 10.x uses an older .NET version and cannot load this build.

Tested with Jellyfin 12.4 in Chromium-based browsers.

## Install

Download `ScreenFit_1.3.0.0.zip` from the [Releases page](https://github.com/Mielsne/jellyfin-plugin-screenfit/releases) and unzip it into a folder called `ScreenFit_1.3.0.0`. The folder then holds a `.dll` and `meta.json`.

### Docker

Copy that folder to the Docker host and run this there. Change `jellyfin` if your container has another name.

```bash
PLUGINS=$(docker exec jellyfin sh -c "ls -d /config/data/plugins /config/plugins 2>/dev/null | head -1")
echo "Plugins folder: $PLUGINS"
```

Continue only if that shows a folder:

```bash
chmod -R a+rX ScreenFit_1.3.0.0
docker exec jellyfin sh -c "rm -rf $PLUGINS/ScreenFit_*"
docker cp ScreenFit_1.3.0.0 jellyfin:$PLUGINS/
docker restart jellyfin
```

The `rm` line removes older versions of this plugin. `/config` must be a volume or a mapped folder, otherwise the plugin is gone when the container is recreated.

### Windows and Linux packages

1. Stop Jellyfin.
2. Delete any older `ScreenFit_` folder from Jellyfin's `plugins` folder and put the new folder there. Usual locations:
   - Windows: `C:\ProgramData\Jellyfin\Server\plugins`
   - Linux: `/var/lib/jellyfin/plugins`
3. Start Jellyfin.

Reload the Jellyfin page with Ctrl+F5 and start a video. The button is next to the settings gear.

To remove the plugin, delete its folder and restart. No Jellyfin files are changed.

## Settings

Dashboard > Plugins > Screen Fit: the ratios and monitor shapes offered in the player. Reload the web page after changing them.

## Limits

- Works where the Jellyfin web player shows the video: browsers, and apps that use that player. Not in apps with their own video player, on Chromecast, or in picture-in-picture.
- Firefox and Safari: a large crop at the bottom can cut off plain text subtitles. Set Subtitles > Subtitle styling to Custom in your user settings to avoid this. Chromium-based browsers do not have this problem.
- While cropping, positioned signs in ASS subtitles can sit slightly off. Subtitles are kept on screen instead.

## Build

Needs the .NET 10 SDK.

    dotnet build Jellyfin.Plugin.ScreenFit -c Release

Without access to NuGet, use the DLLs of an installed server:

    dotnet build Jellyfin.Plugin.ScreenFit -c Release -p:JellyfinRefDir="C:\Program Files\Jellyfin\Server"

Test the layout and input logic (needs Node.js):

    node --test tests/screenfit.test.js

## How it works

| File | Purpose |
| --- | --- |
| `ScriptInjectionMiddleware.cs` | Adds one script tag to the web client's index page while it is served. |
| `Api/ScreenFitController.cs` | Serves the script and its settings. |
| `Web/screenfit.js` | The button, the panel and the picture layout. |
| `Configuration/` | Settings and the settings page. |
| `meta.json` | Plugin details for Jellyfin. Raise the version here and in the `.csproj` together. |

## Licence

GPLv3, see [LICENSE](LICENSE).

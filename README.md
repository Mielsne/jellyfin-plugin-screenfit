<p align="center"><img src="images/logo.png" alt="Screen Fit" width="480"></p>

# Screen Fit for Jellyfin

[![Test and release](https://github.com/Mielsne/jellyfin-plugin-screenfit/actions/workflows/release.yml/badge.svg)](https://github.com/Mielsne/jellyfin-plugin-screenfit/actions/workflows/release.yml)

Adds an aspect ratio and crop button to the Jellyfin web player, next to the settings gear. Fix stretched video or remove black bars, with no transcoding.

- **Aspect ratio**: Jellyfin's own Auto, Zoom and Stretch, plus specific ratios such as 4:3, 16:9 and 2.39:1. Use a specific ratio when a video looks stretched or squashed. The Aspect Ratio entry in the settings gear is hidden, because its choices are here now.
- **Crop**: cuts the edges evenly until the picture has the shape of a monitor: 1:1, 5:4, 4:3, 3:2, 16:10, 16:9, 21:9, 32:10 or 32:9. Use it to remove black bars that are part of the video.

Both can be used together: the aspect ratio sets the shape of the whole frame, then the crop cuts from it.
A crop within 3% of the shape of the player area fills it exactly. Monitors sold as 21:9 are really 2.37 or 2.39, so a strict 21:9 crop would leave thin bars.
Every video starts with the aspect ratio on Auto and the crop off. Nothing is saved.
The change happens in the browser. The stream stays the same, so the server does not transcode for it.

## Requirements

Jellyfin server 12.0 or newer. Jellyfin 10.x uses an older .NET version and cannot load this build.

Every version is tested in Chromium against the current Jellyfin release before it is published.

## Install

Add the plugin repository to Jellyfin. This works the same in Docker, on Windows and on Linux.

1. In Jellyfin, go to Dashboard > Plugins > Manage Repositories and choose New Repository.
2. Use the name `Screen Fit` and this URL:

   ```
   https://raw.githubusercontent.com/Mielsne/jellyfin-plugin-screenfit/main/manifest.json
   ```

3. Go back to Plugins, open Screen Fit and choose Install.
4. Restart Jellyfin, reload the page with Ctrl+F5 and start a video. The button is next to the settings gear.

Jellyfin installs new versions through its scheduled task for plugin updates.

To remove the plugin, uninstall it on the same page and restart. No Jellyfin files are changed.

## Install by hand

Only needed when the server cannot reach GitHub. Download the newest zip from the [Releases page](https://github.com/Mielsne/jellyfin-plugin-screenfit/releases) and unzip it into a folder with the same name, such as `ScreenFit_1.3.2.0`. The folder then holds a `.dll` and `meta.json`.

### Docker

Copy that folder to the Docker host and run this there. Change `jellyfin` if your container has another name.

```bash
PLUGINS=$(docker exec jellyfin sh -c "ls -d /config/data/plugins /config/plugins 2>/dev/null | head -1")
echo "Plugins folder: $PLUGINS"
```

Continue only if that shows a folder:

```bash
chmod -R a+rX ScreenFit_1.3.2.0
docker exec jellyfin sh -c "rm -rf $PLUGINS/ScreenFit_*"
docker cp ScreenFit_1.3.2.0 jellyfin:$PLUGINS/
docker restart jellyfin
```

The `rm` line removes older versions of this plugin. `/config` must be a volume or a mapped folder, otherwise the plugin is gone when the container is recreated.

### Windows and Linux packages

1. Stop Jellyfin.
2. Delete any older `ScreenFit_` folder from Jellyfin's `plugins` folder and put the new folder there. Usual locations:
   - Windows: `C:\ProgramData\Jellyfin\Server\plugins`
   - Linux: `/var/lib/jellyfin/plugins`
3. Start Jellyfin.

## Settings

Dashboard > Plugins > Screen Fit: the ratios and monitor shapes offered in the player. Reload the web page after changing them.

## Limits

- Works where the Jellyfin web player shows the video: browsers, and apps that use that player. Not in apps with their own video player, on Chromecast, or in picture-in-picture.
- Firefox and Safari: a large crop at the bottom can cut off plain text subtitles. Set Subtitles > Subtitle styling to Custom in your user settings to avoid this. Chromium-based browsers do not have this problem.
- While cropping, positioned signs in ASS subtitles can sit slightly off. Subtitles are kept on screen instead.

## Development

Needs the .NET 10 SDK, Node.js 24 and, for the player tests, Docker on Linux or macOS.

| Command | What it does |
| --- | --- |
| `dotnet build Jellyfin.Plugin.ScreenFit -c Release` | Builds the plugin. |
| `npm ci` | Installs the test tools. |
| `npx playwright install chromium` | Installs the test browser. |
| `npm test` | Tests the layout and release logic. |
| `tests/run-in-jellyfin.sh <zip>` | Starts Jellyfin in Docker with the plugin and tests the player in a browser. |

To test against another Jellyfin version, set `JELLYFIN_IMAGE`, for example `jellyfin/jellyfin:12.0`.

### Release a new version

1. In `Jellyfin.Plugin.ScreenFit/meta.json`, raise `version` and describe the change in `changelog`. The version is not written down anywhere else.
2. Commit and push to `main`.

The [pipeline](.github/workflows/release.yml) then does the rest:

1. It builds the plugin and runs all tests, including the player tests in a real Jellyfin server.
2. Only if everything passes, it publishes the zip on the Releases page.
3. It adds the version to `manifest.json`, where Jellyfin servers find it. That is a commit by `github-actions[bot]`, so run `git pull` before your next change.

A push without a new version, or a pull request, is tested but not released. If a release fails halfway, start it again from the Actions tab.

## How it works

| File | Purpose |
| --- | --- |
| `Jellyfin.Plugin.ScreenFit/ScriptInjectionMiddleware.cs` | Adds one script tag to the web client's index page while it is served. |
| `Jellyfin.Plugin.ScreenFit/Api/ScreenFitController.cs` | Serves the script and its settings. |
| `Jellyfin.Plugin.ScreenFit/Web/screenfit.js` | The button, the panel and the picture layout. |
| `Jellyfin.Plugin.ScreenFit/Configuration/` | Settings and the settings page. |
| `Jellyfin.Plugin.ScreenFit/meta.json` | Plugin details and version. |
| `manifest.json` | The plugin repository that Jellyfin servers read. Written by the pipeline. |
| `scripts/release.js` | Adds a version to `manifest.json`. |
| `tests/` | Tests for the logic, and for the player with a made-up library and a test video. |

## Licence

GPLv3, see [LICENSE](LICENSE).

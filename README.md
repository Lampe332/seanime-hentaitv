<p align="center"><img src="assets/icon.png" width="48" height="48" alt="Hentai.tv"></p>

# Hentai.tv for Seanime

An unofficial **18+ streaming provider for Windows x64**. It matches AniList titles with Hentai.tv, loads episode lists and resolves playback through a local WebView2 helper. The tested titles required no site login or API key.

## Install

1. Download the Windows ZIP from **Releases**, extract it and start `HentaiTV.exe` on the PC hosting Seanime. Look for the H icon in the system tray.
2. Copy the link to the separate `hentaitv.json` release asset into Seanime's extension installer. For local installation, copy the JSON from the ZIP into `%APPDATA%\Seanime\extensions` and restart Seanime.
3. Enable online streaming, open an anime and select **Hentai.tv** in sub mode. If a title is missing, search for the name used on the site and map it manually.

The helper requires [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and [.NET 8 Desktop Runtime x64](https://dotnet.microsoft.com/download/dotnet/8.0). Start it once per Windows session. The extension does not install the helper or configure automatic startup. Builds are unsigned.

## How it works

Seanime requests the catalog and episode pages. The helper accepts player IDs on `127.0.0.1:43768`, opens the embedded player in a muted InPrivate WebView2 window, reads the playlist entry and closes the window. The third-party player can make network requests, including advertising requests. Playback URLs are temporary. If one expires, refresh the source. Servers that deny loopback access cannot use this helper.

Tested with Seanime Denshi 3.10.5 on Windows x64. Only supported NHPlayer MP4 sources are handled. Some seasons appear as one file, so progress may differ from AniList. The site may change or have damaged files. Use only content you are authorized to access.

## Update or remove

Exit the helper from the tray before replacing it. Update the extension in Seanime or replace the local JSON file. To uninstall, remove the extension and the extracted helper files. A local build without a repository argument has no remote update URL.

## Build and release

On Windows x64 use PowerShell 7.4+, Node.js 24 and the .NET SDK pinned in [global.json](global.json).

```powershell
./build.ps1
```

The build runs offline provider tests, restores locked NuGet dependencies and writes the Windows ZIP, manifest and SHA-256 checksums to `dist`. Pass `-Repository owner/repo` for a GitHub release build. The manifest then uses the [latest published release asset](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) for extension updates.

For a public GitHub repository, run **Actions → Build and draft release → Run workflow** on the default branch. Review the draft and publish it when ready. Keep the manifest asset named `hentaitv.json`. Bump `Version` in `helper/HentaiTV.csproj` for the next release. See [third-party notices](NOTICE.md).

<p align="center"><img src="assets/icon.png" width="48" height="48" alt="Hentai.tv"></p>

# Hentai.tv for Seanime

An unofficial **18+ streaming provider for Windows x64**. It checks Hentai.tv first, then Hanime, then HentaiOcean. One provider in Seanime handles all three sources. The tested titles required no site login or API key.

## Install

**Updating from 2.2?** Exit the old tray app first and replace both the JSON and the helper. The new sources require the 2.3 helper.

1. Download the Windows ZIP from [Releases](https://github.com/Lampe332/seanime-hentaitv/releases/latest), extract it and start `HentaiTV.exe` on the PC hosting Seanime. Look for the H icon in the system tray.
2. Copy the [provider manifest link](https://github.com/Lampe332/seanime-hentaitv/releases/latest/download/hentaitv.json) into Seanime's extension installer. For local installation, copy the JSON from the ZIP into `%APPDATA%\Seanime\extensions` and restart Seanime.
3. Enable online streaming, open an anime and select **Hentai.tv** in sub mode. If a title is missing, search for the name used on the site and map it manually.

The helper requires [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and [.NET 8 Desktop Runtime x64](https://dotnet.microsoft.com/download/dotnet/8.0). Start it once per Windows session. The extension does not install the helper or configure automatic startup. Builds are unsigned.

## How it works

The provider looks for a title on Hentai.tv. Before falling back, it can also try the other AniList title. If no confident match is found, it checks the public Hanime index and then the HentaiOcean index. The helper caches each index in memory for 15 minutes. Manual search displays the backup source next to its title.

If a numbered main episode is missing or its MP4 returns HTTP 403, 404 or 410 to a small range request, the provider looks for a matching series and episode number on the backups. A failing Hanime lookup can continue to HentaiOcean. This does not repair a damaged file or switch streams mid-playback. A compilation and a series split into episodes may have different numbering. Manual mappings and cached results can affect selection.

Two uploads with observed seek errors use a verified Hanime alternative first. These are *Consenting Adultery* episode 1 and the *Yubisaki kara Honki no Netsujou* season 2 compilation. The original remains available to the provider if that lookup fails.

The Windows helper accepts local requests on `127.0.0.1:43768`. It reads the regular player playlist in a muted InPrivate WebView2 window for NHPlayer and Hanime. For HentaiOcean it uses the site's listed MP4 mirrors. Pages may load third-party resources, including ads. Playback URLs are temporary. Refresh the source if one expires. Servers that deny loopback access cannot use this helper.

Tested with Seanime Denshi 3.10.5 on Windows x64. Use only content you are authorized to access. Availability depends on the source and on Seanime's release status for each title.

## Update or remove

Exit the helper from the tray before replacing it. Update the extension in Seanime or replace the local JSON file. To uninstall, remove the extension and the extracted helper files. A local build without a repository argument has no remote update URL.

## Build and release

On Windows x64 use PowerShell 7.4+, Node.js 24 and the .NET SDK pinned in [global.json](global.json).

```powershell
./build.ps1
```

The build runs offline provider tests, restores locked NuGet dependencies and writes the Windows ZIP, manifest and SHA-256 checksums to `dist`. Pass `-Repository owner/repo` for a GitHub release build. The manifest then uses the [latest published release asset](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) for extension updates.

For a public GitHub repository, run **Actions → Build and draft release → Run workflow** on the default branch. Review the draft and publish it when ready. Keep the manifest asset named `hentaitv.json`. Bump `Version` in `helper/HentaiTV.csproj` for the next release. See [third-party notices](NOTICE.md).

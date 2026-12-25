# <img src="assets/icon.png" width="32" height="32" alt="Hentai.tv"> Hentai.tv for Seanime

**The last NSFW streaming extension you’ll ever need for Seanime.**

18+ only · Windows x64 · Unofficial

Pick **Hentai.tv** once. The provider checks Hentai.tv first, then tries Hanime and HentaiOcean when an episode is missing or a source fails its HTTP check. One plugin includes the provider and a helper that starts and stops with the Seanime server.

## Install Hentai.tv Auto-Start

Use the default Seanime data folder on **Windows 11 x64 or Windows 10 22H2 x64** with Windows PowerShell 5.1 available at its standard location on C:. The helper uses the [.NET Framework included in Windows](https://learn.microsoft.com/dotnet/framework/install/on-windows-and-server). You do not need to install .NET 8. Seanime Strict mode disables the required system access.

1. Install **Hentai.tv Auto-Start** from a marketplace that lists it, or paste this URL into Seanime’s extension installer.

   ```text
   https://github.com/Lampe332/seanime-hentaitv/releases/latest/download/hentaitv-bundle.json
   ```

2. Open **Extensions → Grant → Grant permissions** for the plugin. If the server PC lacks Microsoft WebView2, confirm the included [Microsoft online setup](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution#online-only-deployment) there. It needs internet access. PCs with WebView2 skip this step automatically.
3. When Seanime asks to enable **Hentai.tv** (`hentaitv-managed`), select **Allow**.
4. Open a title in **Online Streaming**, choose **Sub** and select **Hentai.tv**.

You should see one Hentai.tv option in the streaming menu. The plugin and its managed provider appear separately under Extensions. You can leave both enabled. Seanime remembers the permissions across normal restarts. Secure mode may ask additional questions.

**Tested on Seanime Denshi 3.10.5.** The [v2.5.0 release](https://github.com/Lampe332/seanime-hentaitv/releases/tag/v2.5.0) includes one installable JSON. The [marketplace index](https://github.com/Lampe332/seanime-hentaitv/releases/latest/download/marketplace.json) is for adding the listing to a marketplace. Upgrading from a test build requires a new grant.

**Upgrading from [v2.3.1](https://github.com/Lampe332/seanime-hentaitv/releases/tag/v2.3.1).** Exit the old tray helper. Uninstall the old manual provider and any Hentai.tv Standalone test version in Extensions. The bundle creates only the managed provider and has no separate tray icon. The old `hentaitv.json` update URL will not migrate you to the plugin. The manual files remain on the v2.3.1 release.

## What you grant

- **System** lets the plugin locate AppData, install and verify the bundled files under `%APPDATA%\Seanime\HentaiTV\<version>`, and write `%APPDATA%\Seanime\extensions\hentaitv-managed.json`. A fixed Windows PowerShell command checks the SHA-256 digest of the bundled `HentaiTV.exe`, starts it with `--seanime` and exits. The helper is unsigned. It installs no service or Windows login task.
- **Extensions** lets the plugin request [Seanime's approval to enable the provider](https://github.com/5rahim/seanime/blob/v3.10.5/internal/plugin/extensions.go#L33-L67). The launcher sends a local heartbeat to `127.0.0.1:43769/session/<version>`. The helper exits about 7–10 seconds after heartbeats stop. Minimizing Seanime to the tray keeps the server running.
- **WebView2 setup** runs only with your separate approval if the runtime is missing. The helper verifies the included installer's Microsoft signature. Microsoft setup downloads the shared Evergreen runtime. Other applications may use it and Microsoft manages its updates.
- The provider and helper contact the video sites for search and playback. The helper uses a muted InPrivate WebView2 window for NHPlayer and Hanime. Pages may load third-party resources including ads. Use only content you are authorized to access. See [third-party notices](NOTICE.md).

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No Hentai.tv option | Check that Online Streaming and the plugin are enabled. If you missed the activation request, reload extensions and enable Hentai.tv. |
| Helper unavailable | Check Windows PowerShell, the default Windows paths and port 43769. Reload **Hentai.tv Auto-Start** after fixing the problem. The bundled helper has no Windows tray icon. |
| WebView2 setup declined or blocked | Run Seanime as a standard user, check network access and reload the plugin to retry. On managed devices, ask your administrator if setup is blocked. |
| Wrong title or episode | Search by the site's title and map it manually. Compilations and split episodes can use different numbering. |
| Playback fails | Refresh the source to renew an expired link. The provider checks alternate sources for missing episodes and certain HTTP errors. It cannot repair a damaged file during playback. |

To uninstall, remove **Hentai.tv Auto-Start** first, then **Hentai.tv** (`hentaitv-managed`). Once the helper exits, you can delete its version folder. The shared Microsoft WebView2 Runtime remains installed.

<details>
<summary>Source selection</summary>

The provider tries Hentai.tv first, including an alternate AniList title when available. It then checks Hanime and HentaiOcean in order. The helper caches backup indexes in memory for 15 minutes. Manual search labels backup results by source.

If the main MP4 returns HTTP 403, 404 or 410 during a range check, the provider looks for the same series and episode on the backup sites. Two uploads with observed seek errors prefer the verified Hanime version first, *Consenting Adultery* episode 1 and the *Yubisaki kara Honki no Netsujou* season 2 compilation. The original remains available as a fallback.

</details>

## Build and verify

On Windows x64, use PowerShell 7.4+, Node.js 24 and the .NET SDK pinned in [global.json](global.json).

```powershell
./build.ps1 -Repository Lampe332/seanime-hentaitv
```

The build restores locked packages, downloads the pinned Evergreen bootstrapper from Microsoft, verifies its SHA-256 and Authenticode signature and tests the provider, launcher, marketplace index and checksums. Only `dist/release/` contains the files for publication. It has one installable plugin, one marketplace index and `SHA256SUMS.txt`. The **Build and draft release** workflow runs on the default branch. Creating an unpublished draft requires selecting the draft option.

Use `./build.ps1` for a local plugin without an update URL. The optional `-Manual` switch produces a separate development ZIP outside the release folder.

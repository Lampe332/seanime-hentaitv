# Hentai.tv Auto-Start 2.5.0

**The last NSFW streaming extension you’ll ever need for Seanime.**

18+ only · Windows x64 · Unofficial

Hentai.tv, Hanime and HentaiOcean now share one install. Select Hentai.tv in Online Streaming and the provider checks the other sources when an episode is missing or a link fails its HTTP check. The bundled helper starts and stops with the Seanime server without a separate tray icon.

## Install

1. Choose **Hentai.tv Auto-Start** in a marketplace carrying this version or paste this URL into Seanime’s extension installer.

   ```text
   https://github.com/Lampe332/seanime-hentaitv/releases/latest/download/hentaitv-bundle.json
   ```

2. Select **Grant → Grant permissions**. Only if Microsoft WebView2 is missing, confirm the included Microsoft online setup on the server PC.
3. Select **Allow** when Seanime asks to enable Hentai.tv. In **Online Streaming**, select **Sub → Hentai.tv**.

Windows 11 x64 or Windows 10 22H2 x64 with standard Windows and Seanime paths is required. The helper uses the .NET Framework included in Windows. No .NET 8 installation is needed. The package contains a signed Microsoft bootstrapper. Installing the shared WebView2 runtime requires internet access.

A fixed Windows PowerShell command checks and starts the unsigned helper. Review the grant when upgrading from a test build. Secure mode can ask additional questions. Strict mode is unsupported.

**Coming from [v2.3.1](https://github.com/Lampe332/seanime-hentaitv/releases/tag/v2.3.1)?** Exit the old tray helper and remove the manual and Standalone providers before switching.

Only `hentaitv-bundle.json` is installable. The other assets are the marketplace index and SHA-256 checksums.

## Tested on Seanime Denshi 3.10.5

Fresh install and full server restart passed. Five episodes played across all three sources, with audio and video checked at the start, 65% and 95%. The missing-WebView2 flow was simulated. The test PC already had WebView2.

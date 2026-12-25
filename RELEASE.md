# Hentai.tv Auto-Start 2.5.1

18+ only · Windows x64 · Unofficial

- The permissions dialog now lists six paths instead of 23. Helper files are grouped by exact name.
- Auto-Start no longer requests permission to manage extensions. This removes the second “Allow” prompt for provider activation.
- Both entries use a PNG icon and include setup notes and a documentation link.

**Upgrading from 2.5.0?** Update Auto-Start and review the changed permissions once. Keep both entries enabled. Auto-Start runs the Windows helper and Hentai.tv supplies the streams.

## Install

1. Choose **Hentai.tv Auto-Start** in a marketplace carrying this version or paste this URL into Seanime’s extension installer.

   ```text
   https://github.com/Lampe332/seanime-hentaitv/releases/latest/download/hentaitv-bundle.json
   ```

2. Select **Grant → Grant permissions**. Only if Microsoft WebView2 is missing, confirm the included Microsoft online setup on the server PC.
3. Select **Online Streaming → Sub → Hentai.tv**. If it is missing after setup, restart the server once. Enable it manually if previously disabled.

Windows 11 x64 or Windows 10 22H2 x64 with standard Windows and Seanime paths is required. The helper uses the .NET Framework included in Windows. No .NET 8 installation is needed. The package contains a signed Microsoft bootstrapper. Installing the shared WebView2 runtime requires internet access.

A fixed Windows PowerShell command checks and starts the unsigned helper. Review the grant when upgrading from a test build. Secure mode can ask additional questions. Strict mode is unsupported.

**Coming from [v2.3.1](https://github.com/Lampe332/seanime-hentaitv/releases/tag/v2.3.1)?** Exit the old tray helper and remove the manual and Standalone providers before switching.

Only `hentaitv-bundle.json` is installable. The other assets are the marketplace index and SHA-256 checksums.

## Verification

The Windows build passed offline provider tests, simulated installation and restart checks, and package verification. Live playback in Seanime was not retested for this patch.

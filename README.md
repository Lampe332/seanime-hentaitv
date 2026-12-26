<h1 align="center">
  <img src="assets/icon.png" width="48" height="48" alt="Hentai.tv"><br>
  Hentai.tv for Seanime
</h1>

<p align="center">
  Unofficial streaming provider for Seanime · Windows x64 · <strong>18+</strong>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="https://github.com/Lampe332/seanime-hentaitv/releases/latest">Latest release</a>
</p>

Stream from **Hentai.tv** without leaving Seanime. If an episode is missing or its video link fails the initial check, the provider looks for the same episode on **HentaiHaven**, **Hanime**, then **HentaiOcean**. Some sites use the same player. If it fails, the provider skips that player on the next site.

## Installation

On the PC running the Seanime server, you'll need Windows 11 x64 or Windows 10 22H2 x64. Use Seanime's default data folder and the built-in Windows PowerShell 5.1 on `C:`.

> [!IMPORTANT]
> Auto-Start uses Windows PowerShell to verify and launch an unsigned helper. Seanime's Strict mode blocks the system access it needs.

1. Open Seanime's extension installer and paste this URL.

   ```text
   https://github.com/Lampe332/seanime-hentaitv/releases/latest/download/hentaitv-bundle.json
   ```

2. Find **Hentai.tv Auto-Start** in **Extensions** and select **Grant → Grant permissions**.
3. If prompted, approve the Microsoft WebView2 installation on the server PC.
4. Choose **Allow** when Seanime asks to enable **Hentai.tv**.

To watch an episode, open **Online Streaming → Sub → Hentai.tv**.

### Finding a series

Automatic matching checks the original and English titles. It can also recognize a shorter catalog title when the longer name adds a subtitle. Season numbers and specials stay separate.

In manual search, use `haven: Title` to choose HentaiHaven directly. The prefixes `hanime:` and `ocean:` also work. The first lookup can take longer while the helper loads a site's public index. The helper caches indexes locally for 15 minutes.

## What gets installed

One download adds two entries to **Extensions**. Keep both enabled.

| Extension | What it does |
| :--- | :--- |
| **Hentai.tv Auto-Start** | Starts the helper with the Seanime server and keeps the provider up to date. |
| **Hentai.tv** | Finds episodes and video links. This is the entry you'll see in the player. |

The helper stops when you shut down the server. If you minimize Seanime to the system tray, both keep running.

## Troubleshooting

<details>
<summary><strong>Hentai.tv is missing from the player</strong></summary>

Turn on Online Streaming and check both entries in **Extensions**. If you declined the activation prompt, restart the Seanime server and enable **Hentai.tv** in **Extensions**.

</details>

<details>
<summary><strong>Seanime says the helper is unavailable</strong></summary>

Check that Windows PowerShell 5.1 is available and no other app is using port `43769`. Then reload **Hentai.tv Auto-Start**. Reloading also lets you retry WebView2 setup if you skipped it.

</details>

<details>
<summary><strong>The wrong episode plays or the video won't load</strong></summary>

Search for the original title and select the matching series manually. Some sites group several episodes into one video, so the numbering can differ.

If the video link has expired, refresh the source and try again.

</details>

## Updates and removal

Update **Hentai.tv Auto-Start** to get the latest provider and helper. Choose **Allow** if Seanime asks to enable the provider again.

To uninstall, remove **Hentai.tv Auto-Start** first, then **Hentai.tv**. The shared Microsoft WebView2 runtime stays installed.

---

[Release history](https://github.com/Lampe332/seanime-hentaitv/releases) · [Third-party notices](NOTICE.md)

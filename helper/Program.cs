using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Net;

using System.Text.Json;
using System.Text.RegularExpressions;

internal static class Program
{
    const string Base = "http://127.0.0.1:43768/";
    const string Host = "nhplayer.com";
    static readonly SemaphoreSlim PlayerSlot = new(1, 1);
    static readonly Regex Id = new(@"\A[A-Za-z0-9_-]{5,80}\z");
    static readonly Regex MediaHost = new(@"\A(?:[a-z0-9-]+\.)*(?:1hanime\.com|nhplayer\.com)\z");
    static readonly string Folder = Path.Combine(Path.GetTempPath(), "Seanime-HentaiTV-WebView");

    [STAThread]
    static void Main()
    {
        using var mutex = new Mutex(true, @"Local\Seanime-HentaiTV-WebView", out var first);
        if (!first) return;
        Application.EnableVisualStyles();
        using var listener = new HttpListener();
        listener.Prefixes.Add(Base);
        try { listener.Start(); }
        catch (HttpListenerException e) { Environment.ExitCode = e.ErrorCode; return; }
        using var icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        using var tray = new NotifyIcon { Icon = icon ?? SystemIcons.Application, Text = "Hentai.tv für Seanime · " + Application.ProductVersion, Visible = true };
        using var menu = new ContextMenuStrip();
        menu.Items.Add("Seanime · Hentai.tv " + Application.ProductVersion).Enabled = false;
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Hentai.tv beenden", null, (_, _) => Application.Exit());
        tray.ContextMenuStrip = menu;
        var context = new WindowsFormsSynchronizationContext();
        SynchronizationContext.SetSynchronizationContext(context);
        _ = Listen(listener);
        Application.Run();
        tray.Visible = false;
    }

    static async Task Listen(HttpListener listener)
    {
        while (listener.IsListening)
        {
            try { _ = Process(await listener.GetContextAsync()); }
            catch (HttpListenerException) { break; }
            catch (ObjectDisposedException) { break; }
        }
    }

    static async Task Process(HttpListenerContext ctx)
    {
        var req = ctx.Request;
        var res = ctx.Response;
        bool acquired = false;
        try
        {
            res.Headers["Cache-Control"] = "no-store";
            if (req.UserHostName != "127.0.0.1:43768" || req.Headers["Origin"] != null ||
                req.HttpMethod != "POST" || req.Headers["X-Seanime-Provider"] != "hentaitv" ||
                !req.RawUrl!.StartsWith("/resolve/", StringComparison.Ordinal) || !Id.IsMatch(req.RawUrl[9..]))
            { res.StatusCode = 403; return; }
            acquired = await PlayerSlot.WaitAsync(TimeSpan.FromSeconds(4));
            if (!acquired) { res.StatusCode = 429; return; }
            var data = await Resolve(req.RawUrl[9..]);
            var bytes = JsonSerializer.SerializeToUtf8Bytes(data);
            res.ContentType = "application/json";
            res.ContentLength64 = bytes.Length;
            await res.OutputStream.WriteAsync(bytes);
        }
        catch (TimeoutException) { res.StatusCode = 504; }
        catch { try { res.StatusCode = 502; } catch (InvalidOperationException) { } }
        finally
        {
            if (acquired) PlayerSlot.Release();
            try { res.Close(); } catch { }
        }
    }

    sealed class PlayerForm : Form { protected override bool ShowWithoutActivation => true; }

    static async Task<object> Resolve(string id)
    {
        // Separate, muted InPrivate WebView. Only the site's player can be navigated.
        using var form = new PlayerForm {
            Width = 1080, Height = 720, ShowInTaskbar = false, Opacity = 0
        };
        using var view = new WebView2 {
            Dock = DockStyle.Fill,
            CreationProperties = new CoreWebView2CreationProperties {
                UserDataFolder = Folder, IsInPrivateModeEnabled = true
            }
        };
        form.Controls.Add(view);
        form.Show();
        await view.EnsureCoreWebView2Async().WaitAsync(TimeSpan.FromSeconds(6));
        var core = view.CoreWebView2;
        core.IsMuted = true;
        core.Settings.AreDefaultScriptDialogsEnabled = false;
        core.Settings.IsWebMessageEnabled = false;
        core.Settings.AreHostObjectsAllowed = false;
        core.DownloadStarting += (_, e) => e.Cancel = true;
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        core.NavigationStarting += (_, e) => e.Cancel = !Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) ||
            u.Scheme != "https" || u.Host != Host || u.AbsolutePath.TrimEnd('/') != "/v/" + id;
        core.Navigate("https://" + Host + "/v/" + id + "/");
        const string query = """
            (() => {
              const button = document.querySelector('.frame .play');
              if (button && window.jQuery && document.readyState === 'complete' && !button.dataset.started) {
                button.dataset.started = '1';
                button.click();
              }
              const frame = document.querySelector('.frame iframe')?.contentWindow;
              const item = frame?.jwplayer?.('player')?.getPlaylistItem?.(0);
              return item?.file || '';
            })()
            """;
        for (int i = 0; i < 54; i++)
        {
            await Task.Delay(250);
            var src = JsonSerializer.Deserialize<string>(await core.ExecuteScriptAsync(query).WaitAsync(TimeSpan.FromSeconds(2)));
            if (!Uri.TryCreate(src, UriKind.Absolute, out var link) || link.Scheme != "https" ||
                !link.IsDefaultPort || link.UserInfo.Length != 0 || !MediaHost.IsMatch(link.Host) ||
                !link.AbsolutePath.EndsWith(".mp4", StringComparison.OrdinalIgnoreCase)) continue;
            return new { url = link.AbsoluteUri, ua = core.Settings.UserAgent };
        }
        throw new TimeoutException();
    }
}

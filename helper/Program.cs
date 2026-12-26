using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

internal static class Program
{
    static bool managed;
    static string address = "127.0.0.1:43768";
    static readonly Stopwatch Lease = new();
    static long leaseDuration = 15000;
#if SEANIME_BUNDLE
    static readonly string SessionPath = "/session/" + typeof(Program).Assembly.GetName().Version.ToString(3);
    static Task<int>? runtimeCheck;
#endif
    const string Host = "nhplayer.com";
    static readonly SemaphoreSlim PlayerSlot = new(1, 1);
    static readonly Regex Route = new(@"\A/(?:resolve/[A-Za-z0-9_-]{5,80}|(?:hanime|ocean)/[a-zA-Z0-9][a-zA-Z0-9_-]{0,299}|catalog/(?:haven|hanime|ocean))\z");
    static readonly Regex MediaHost = new(@"\A(?:[a-z0-9-]+\.)*(?:1hanime\.com|nhplayer\.com)\z");
    static readonly string Folder = Path.Combine(Path.GetTempPath(), "Seanime-HentaiTV-WebView");

    [STAThread]
    static void Main(string[] args)
    {
        managed = args.Length == 1 && args[0] == "--seanime";
#if SEANIME_BUNDLE
        // The bundled helper is controlled entirely by the Seanime plugin.
        if (!managed) { Environment.ExitCode = 2; return; }
#else
        if (args.Length != 0) { Environment.ExitCode = 2; return; }
#endif
        if (managed) address = "127.0.0.1:43769";
        using var mutex = new Mutex(true, @"Local\Seanime-HentaiTV-WebView" + (managed ? "-Managed" : ""), out var first);
        if (!first) return;
        CoreWebView2Environment.SetLoaderDllFolderPath(AppDomain.CurrentDomain.BaseDirectory);
        Application.EnableVisualStyles();
        using var listener = new HttpListener();
        listener.Prefixes.Add("http://" + address + "/");
        try { listener.Start(); }
        catch (HttpListenerException e) { Environment.ExitCode = e.ErrorCode; return; }
#if !SEANIME_BUNDLE
        // Only the separately built manual EXE needs a tray menu to quit.
        using var artwork = typeof(Program).Assembly.GetManifestResourceStream("HentaiTV.ico");
        using var icon = artwork == null ? Icon.ExtractAssociatedIcon(Application.ExecutablePath) : new Icon(artwork);
        using var tray = new NotifyIcon { Icon = icon ?? SystemIcons.Application, Text = "Hentai.tv für Seanime · " + Application.ProductVersion, Visible = true };
        using var menu = new ContextMenuStrip();
        menu.Items.Add("Seanime · Hentai.tv " + Application.ProductVersion).Enabled = false;
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Hentai.tv beenden", null, (_, _) => Application.Exit());
        tray.ContextMenuStrip = menu;
#endif
        var context = new WindowsFormsSynchronizationContext();
        SynchronizationContext.SetSynchronizationContext(context);
        // The lifecycle belongs to the plugin, including reloads and server crashes.
        // The existing, independently launched EXE never needs a heartbeat.
        using var timer = new System.Windows.Forms.Timer { Interval = 500 };
        if (managed)
        {
            Lease.Start();
            timer.Tick += (_, _) => {
                if (Lease.ElapsedMilliseconds >= leaseDuration) Application.Exit();
            };
            timer.Start();
        }
        _ = Listen(listener);
        Application.Run();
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
            if (req.UserHostName != address || req.Headers["Origin"] != null ||
                req.HttpMethod != "POST" || req.Headers["X-Seanime-Provider"] != "hentaitv")
            { res.StatusCode = 403; return; }
#if SEANIME_BUNDLE
            // Stay responsive while the user decides about a missing runtime.
            // A different release must not keep this helper alive during updates.
            if (managed && req.RawUrl == SessionPath)
            {
                leaseDuration = 9000;
                Lease.Restart();
                runtimeCheck ??= Task.Run(WebViewRuntime.Ensure);
                if (!runtimeCheck.IsCompleted) await Task.WhenAny(runtimeCheck, Task.Delay(100));
                if (!runtimeCheck.IsCompleted) { res.StatusCode = 202; return; }
                int code = await runtimeCheck;
                res.StatusCode = code == 0 ? 204 : 500 + code;
                return;
            }
            if (runtimeCheck == null || runtimeCheck.Status != TaskStatus.RanToCompletion || runtimeCheck.Result != 0)
            { res.StatusCode = 503; return; }
#endif
            if (!Route.IsMatch(req.RawUrl!)) { res.StatusCode = 403; return; }
            var parts = req.RawUrl!.Split('/');
            object data;
            if (parts[1] == "catalog") data = await Catalog.Get(parts[2]);
            else if (parts[1] == "ocean") data = await Catalog.Ocean(parts[2]);
            else
            {
                acquired = await PlayerSlot.WaitAsync(TimeSpan.FromSeconds(4));
                if (!acquired) { res.StatusCode = 429; return; }
                data = await Resolve(parts[2], parts[1] == "hanime");
            }
            var bytes = Encoding.UTF8.GetBytes(Compat.Json().Serialize(data));
            res.ContentType = "application/json";
            res.ContentLength64 = bytes.Length;
            await res.OutputStream.WriteAsync(bytes, 0, bytes.Length);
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

    static async Task<object> Resolve(string id, bool hanime)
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
        var host = hanime ? "hanime.tv" : Host;
        var path = (hanime ? "/videos/hentai/" : "/v/") + id;
        core.NavigationStarting += (_, e) => e.Cancel = !Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) ||
            u.Scheme != "https" || u.Host != host || !u.IsDefaultPort || u.AbsolutePath.TrimEnd('/') != path;
        if (hanime)
        {
            // Let the normal web player load its own first-party HLS playlist.
            var ready = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
            core.WebResourceResponseReceived += (_, e) =>
            {
                if (e.Response.StatusCode != 200 || e.Request.Method != "GET" ||
                    !e.Response.Headers.Contains("Content-Type") ||
                    e.Response.Headers.GetHeader("Content-Type").IndexOf("mpegurl",StringComparison.OrdinalIgnoreCase) < 0)
                    return;
                if (Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out var url) && url.Scheme == "https" &&
                    url.IsDefaultPort && url.Host == "hanime.tv" && url.UserInfo.Length == 0)
                    ready.TrySetResult(url.AbsoluteUri);
            };
            core.Navigate("https://hanime.tv" + path);
            var playlist = await ready.Task.WaitAsync(TimeSpan.FromSeconds(13));
            return new { url = playlist, ua = core.Settings.UserAgent };
        }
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
            var src = Compat.Json().Deserialize<string>(await core.ExecuteScriptAsync(query).WaitAsync(TimeSpan.FromSeconds(2)));
            if (!Uri.TryCreate(src, UriKind.Absolute, out var link) || link.Scheme != "https" ||
                !link.IsDefaultPort || link.UserInfo.Length != 0 || !MediaHost.IsMatch(link.Host) ||
                !link.AbsolutePath.EndsWith(".mp4", StringComparison.OrdinalIgnoreCase)) continue;
            var ua = core.Settings.UserAgent;
            return new { url = link.AbsoluteUri, ua };
        }
        throw new TimeoutException();
    }
}

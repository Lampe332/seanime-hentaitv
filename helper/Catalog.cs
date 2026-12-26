using System.Xml;
using System.Xml.Linq;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;

// Read the same public indexes as the websites. No user queries leave the PC here.
internal static class Catalog
{
    private static readonly HttpClient Http = new(new HttpClientHandler {
        AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate, UseCookies = false, AllowAutoRedirect = false
    }) { Timeout = TimeSpan.FromSeconds(14), MaxResponseContentBufferSize = 16000000 };
    private static readonly Regex Slug = new(@"\A[a-zA-Z0-9][a-zA-Z0-9_-]{0,299}\z");
    private static readonly Regex Episode = new(@"^(.*?)(?:\s+(?:Episode|Ep\.?)\s*|\s+)(\d{1,3})$", RegexOptions.IgnoreCase);
    private static readonly Regex OceanCards = new("""
        href="(?:https://hentaiocean\.com)?/watch/([a-z0-9_-]+)"[^>]*>.{0,800}?<img[^>]+alt="([^"]+)"
        """, RegexOptions.Singleline | RegexOptions.IgnoreCase, TimeSpan.FromSeconds(2));
    private static readonly Dictionary<string,(DateTime until, Task<object> value)> Cache = new();

    private sealed class HanimeIndex { public HanimeVideo[] data { get; set; } = []; }
    private sealed class HanimeVideo
    {
        public string? slug { get; set; }
        public string? name { get; set; }
    }
    private sealed class OceanPage
    {
        public OceanInfo[] info { get; set; } = [];
        public OceanMirror[] mirrors { get; set; } = [];
    }
    private sealed class OceanInfo { public string? urlname { get; set; } }
    private sealed class OceanMirror { public string? mirrorurl { get; set; } }

    // Accessed on the WinForms message loop. Share an in-flight request between searches.
    public static Task<object> Get(string site)
    {
        if (Cache.TryGetValue(site, out var e) && e.until > DateTime.UtcNow) return e.value;
        var task = Task.Run(() => Load(site));
        Cache[site] = (DateTime.UtcNow.AddMinutes(15), task);
        _ = ExpireFailed(site, task);
        return task;
    }

    private static async Task ExpireFailed(string site, Task<object> task)
    {
        try { await task; }
        catch { Cache[site] = (DateTime.UtcNow.AddSeconds(20), task); }
    }

    private static async Task<string> Read(string url, string referer)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.Referrer = new Uri(referer);
        req.Headers.UserAgent.ParseAdd("Mozilla/5.0");
        using var r = await Http.SendAsync(req);
        r.EnsureSuccessStatusCode();
        return await r.Content.ReadAsStringAsync();
    }

    // Read the public video sitemap once per cache window. Ignore images,
    // series pages, off-site links and entries without an episode title.
    private static IEnumerable<(string slug, string title)> HavenVideos(string xml)
    {
        XNamespace sitemap = "http://www.sitemaps.org/schemas/sitemap/0.9";
        XNamespace video = "http://www.google.com/schemas/sitemap-video/1.1";
        const string prefix = "https://hentaihaven.co/watch/";
        using var reader = XmlReader.Create(new StringReader(xml), new XmlReaderSettings {
            DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 16_000_000
        });
        foreach (var entry in XDocument.Load(reader).Elements(sitemap+"urlset").Elements(sitemap+"url"))
        {
            var url = (string?)entry.Element(sitemap+"loc");
            var title = (string?)entry.Element(video+"video")?.Element(video+"title");
            if (url == null || title == null || !url.StartsWith(prefix, StringComparison.Ordinal)) continue;
            yield return (url.Substring(prefix.Length).TrimEnd('/'), title);
        }
    }

    private static async Task<object> Load(string site)
    {
        var entries = new List<(string title, string slug, int number)>();
        void Add(string? slug,string? raw)
        {
            if (slug == null || !Slug.IsMatch(slug) || string.IsNullOrWhiteSpace(raw)) return;
            var title = WebUtility.HtmlDecode(raw!).Trim();
            var m = Episode.Match(title);
            int n = 1;
            if (m.Success && m.Groups[1].Length > 0)
            {
                n = int.Parse(m.Groups[2].Value);
                title = m.Groups[1].Value.TrimEnd(' ', '-');
            }
            if (title.Length != 0) entries.Add((title,slug,n));
        }
        if (site == "hanime")
        {
            var json = await Read("https://guest.freeanimehentai.net/api/v11/search_hvs", "https://hanime.tv/");
            var root = Compat.Json().Deserialize<HanimeIndex>(json);
            foreach (var video in root.data) Add(video.slug, video.name);
        }
        else if (site == "haven")
        {
            var xml = await Read("https://hentaihaven.co/sitemap.xml", "https://hentaihaven.co/");
            foreach (var video in HavenVideos(xml)) Add(video.slug, video.title);
        }
        else if (site == "ocean")
        {
            var html = await Read("https://hentaiocean.com/explore", "https://hentaiocean.com/");
            foreach (Match m in OceanCards.Matches(html)) Add(m.Groups[1].Value,m.Groups[2].Value);
        }
        if (entries.Count == 0) throw new InvalidDataException();
        return entries.GroupBy(x=>x.title,StringComparer.OrdinalIgnoreCase).Select(g=>new {
            title=g.Key,
            episodes=g.OrderBy(x=>x.number).ThenBy(x=>x.slug,StringComparer.Ordinal)
                .GroupBy(x=>x.number).Select(items=>items.First()).Select(x=>new {x.slug,x.number}).ToArray()
        }).ToArray();
    }

    public static async Task<object> Ocean(string slug)
    {
        var html = await Read("https://hentaiocean.com/watch/"+slug, "https://hentaiocean.com/");
        var match = Regex.Match(html, @"var\s+jsondata\s*=\s*(\{[^\r\n]+\})",RegexOptions.None,TimeSpan.FromSeconds(1));
        var root = Compat.Json().Deserialize<OceanPage>(match.Groups[1].Value);
        if (root.info.FirstOrDefault()?.urlname != slug) throw new InvalidDataException();
        foreach (var mirror in root.mirrors)
        {
            var address = mirror.mirrorurl;
            if (!Uri.TryCreate(address,UriKind.Absolute,out var u) || u.Scheme!="https" ||
                u.Host is not ("w1.hentaiocean.com" or "w2.hentaiocean.com") ||
                u.AbsolutePath is not ("/play" or "/universal")) continue;
            var file=System.Web.HttpUtility.ParseQueryString(u.Query)["vid"];
            if (string.IsNullOrEmpty(file) || !file.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase)
                || file.IndexOfAny(new[]{'/','\\','\r','\n'})>=0) continue;
            foreach (var host in new[] {u.Host, u.Host=="w1.hentaiocean.com"?"w2.hentaiocean.com":"w1.hentaiocean.com"})
            {
                var url="https://"+host+"/video/h264/"+Uri.EscapeDataString(file);
                using var req=new HttpRequestMessage(HttpMethod.Get,url);
                req.Headers.Referrer=new Uri("https://hentaiocean.com/");
                req.Headers.UserAgent.ParseAdd("Mozilla/5.0");
                req.Headers.Range=new System.Net.Http.Headers.RangeHeaderValue(0,511);
                using var res=await Http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead);
                if(res.IsSuccessStatusCode && res.Content.Headers.ContentType?.MediaType=="video/mp4")
                    return new {url,ua="Mozilla/5.0"};
            }
        }
        throw new InvalidDataException();
    }
}

type SiteVideo = {
  slug: string
  titleSlug: string
  title: string
  ep: number | string
}

class Provider {
  private base = "https://hentai.tv"
  private helper = "http://127.0.0.1:43768/resolve/"
  private slug = /^[a-z0-9][a-z0-9_-]{0,299}$/i

  getSettings() {
    return { episodeServers: ["Default"], supportsDub: false }
  }

  private async page(path: string) {
    const r = await fetch(this.base + path, {
      headers: { Referer: this.base + "/", "User-Agent": "Mozilla/5.0" },
      timeout: 12
    })
    if (!r.ok) throw new Error("Hentai.tv HTTP " + r.status)
    return r
  }

  private async videos(query: string): Promise<SiteVideo[]> {
    const r = await this.page("/api/search?q=" + encodeURIComponent(query) + "&limit=60")
    const data = await r.json()
    if (!Array.isArray(data.videos)) throw new Error("Unerwartete Suchantwort von Hentai.tv")
    return data.videos
  }

  private key(title: string) {
    const roman: Record<string, string> = { ii: "2", iii: "3", iv: "4", vi: "6" }
    return title.toLowerCase()
      .replace(/['`’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
      .replace(/\bthe animation$/, "").trim()
      .replace(/\b(ii|iii|iv|vi)$/, s => roman[s])
      .replace(/\bwo\b/g, "o").replace(/\bseason\b/g, "").replace(/ +/g, " ").trim()
  }

  async search(opts: SearchOptions) {
    if (opts.dub) return []
    const q = (opts.query || "").trim().replace(/\s+/g, " ")
    if (!q) return []
    const auto = !!(opts.media && opts.media.id)
    const key = this.key(q)
    const main = this.key(q.split(/[:：~～]/)[0])
    const wanted = key.match(/(?:^| )(\d{1,2})(?: |$)/)
    const seen = new Set<string>()
    const results: {id: string, title: string, url: string, subOrDub: string, score: number}[] = []
    const queries = [q]
    const stem = key.split(" ").slice(0, 3).join(" ")
    // The site can interpret "Title 3" as the third episode of season one.
    if (key && (wanted || /the animation$/i.test(q))) queries.unshift(key.replace(/ /g, "-"))
    if (main && main !== key && main.length >= 4) queries.push(main)
    if (stem.length >= 8 && stem !== key) queries.push(stem)
    const short = key.split(" ").slice(0, 2).join(" ")
    if (short.length >= 4) queries.push(short)
    if (key) queries.push(key)
    const tried = new Set<string>()
    for (const query of queries) {
      if (tried.has(query.toLowerCase()) || tried.size >= 3) continue
      tried.add(query.toLowerCase())
      const videos = await this.videos(query)
      for (const v of videos) {
        const id = v.titleSlug || v.slug
        if (!id || !this.slug.test(id) || seen.has(id)) continue
        seen.add(id)
        const title = (v.title || id).trim()
        const cand = this.key(title)
        const n = cand.match(/(?:^| )(\d{1,2})(?: |$)/)
        const candidateMain = this.key(title.split(/[:：~～]/)[0])
        const volumeZero = main.endsWith(" rei") && main.split(" ").length >= 3 &&
          candidateMain === main.slice(0, -4) + " zero" && main !== key && candidateMain !== cand
        const abbreviated = cand === stem && cand.length >= 10 && key.startsWith(cand + " de ")
        let score = 0
        if (key && cand === key) score = 100
        else if (key && cand === key + " 1") score = 95
        else if (main && cand === main && !wanted) score = 90
        else if (volumeZero || abbreviated) score = 91
        else if (cand.length >= 5 && (key.startsWith(cand + " ") || cand.startsWith(key + " "))) score = 65
        else if (short && cand.startsWith(short + " ")) score = 50
        if (auto && key) {
          if (wanted && (!n || n[1] !== wanted[1])) continue
          if (!wanted && n && n[1] !== "1") continue
          if (score === 50 && key.split(" ").length > 4 &&
              !key.split(" ").slice(2).some(w => w.length >= 4 && cand.split(" ").includes(w))) continue
          if (!score && !key.split(" ").some(w => w.length >= 4 && cand.split(" ").includes(w))) continue
        }
        results.push({ id, title, score, subOrDub: "sub", url: this.base + "/series/" + id })
      }
      if (results.some(x => x.score >= 90) || (!auto && results.length)) break
    }
    results.sort((a, b) => b.score - a.score)
    // Pass the verified alias to Seanime's title matcher for shortened catalog titles.
    if (auto && results.length && results[0].score >= 90) return [{id: results[0].id, title: q, url: results[0].url, subOrDub: "sub"}]
    return results.map(x => ({id: x.id, title: x.title, url: x.url, subOrDub: x.subOrDub}))
  }

  // Join streamed Next.js chunks before parsing. Some objects span two scripts.
  private seriesData(html: string, id: string): SiteVideo[] {
    const scripts = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g
    let hit, body = ""
    while ((hit = scripts.exec(html)) !== null) {
      try { body += JSON.parse(hit[1]) } catch (_) {}
    }
    const items: SiteVideo[] = []
    const visit = (node: any) => {
      if (!node || typeof node !== "object") return
      if (node.titleSlug === id && node.slug) { items.push(node); return }
      for (const k of Object.keys(node)) visit(node[k])
    }
    for (const line of body.split("\n")) {
      if (line.indexOf('"titleSlug"') < 0) continue
      try { visit(JSON.parse(line.slice(line.indexOf(":") + 1))) } catch (_) {}
    }
    return items
  }

  async findEpisodes(id: string) {
    if (!id || !this.slug.test(id)) return []
    let videos: SiteVideo[] = []
    let expected = 0
    try {
      const page = await this.page("/series/" + id)
      const html = await page.text()
      expected = Number((html.match(/"numberOfEpisodes"\s*:\s*"?(\d+)/) || [])[1]) || 0
      videos = this.seriesData(html, id)
    } catch (_) { /* Some single releases only exist in search. */ }
    // Some Next.js data chunks contain a mix of metadata, text and episode objects.
    // Cross-check the declared size and gaps against the exact title in the catalog.
    const unique = new Set(videos.map(v => v.slug))
    const numbers = videos.map(v => Number(v.ep)).filter(n => Number.isInteger(n))
    const gap = numbers.length > 0 && (Math.min(...numbers) > 1 ||
      Math.max(...numbers) - Math.min(...numbers) + 1 > new Set(numbers).size)
    if (!videos.length || unique.size < expected || gap) {
      try {
        const extra = await this.videos(id)
        videos.push(...extra.filter(v => (v.titleSlug || v.slug) === id))
      } catch (err) {
        if (!videos.length) throw err
      }
    }
    const episodes = []
    const seen = new Set<number>()
    for (const v of videos) {
      if ((v.titleSlug || v.slug) !== id || !v.slug || !this.slug.test(v.slug)) continue
      const suffix = v.slug.match(/-episode-(\d+)$/)
      const number = v.ep != null && String(v.ep).trim() ? Number(v.ep) : suffix ? Number(suffix[1]) : 1
      if (!Number.isInteger(number) || number < 0 || seen.has(number)) continue
      seen.add(number)
      episodes.push({ id: v.slug, number, title: "Episode " + number,
        url: this.base + "/hentai/" + v.slug })
    }
    return episodes.sort((a, b) => a.number - b.number)
  }

  async findEpisodeServer(episode: EpisodeDetails, _server: string) {
    if (!episode.id || !this.slug.test(episode.id)) throw new Error("Ungültige Episode")
    const page = await this.page("/hentai/" + episode.id)
    const html = await page.text()
    const m = html.match(/<iframe\b[^>]*\bsrc=["']https:\/\/nhplayer\.com\/v\/([a-zA-Z0-9_-]{5,80})\/?["']/i)
      || html.match(/"embedUrl"\s*:\s*"https:\/\/nhplayer\.com\/v\/([a-zA-Z0-9_-]{5,80})\/?"/)
    if (!m) throw new Error("Kein unterstützter Player auf der Episodenseite")
    let response
    try {
      const resolve = () => fetch(this.helper + m[1], {
        method: "POST", body: "{}", timeout: 24,
        headers: { "X-Seanime-Provider": "hentaitv", "Content-Type": "application/json" }
      })
      response = await resolve()
      if (response.status === 429 && typeof setTimeout === "function") {
        await new Promise(done => setTimeout(done, 2400))
        response = await resolve()
      }
    } catch (_) { throw new Error("HentaiTV.exe auf dem Seanime-PC starten und erneut laden.") }
    if (!response.ok) throw new Error("Hentai.tv Player HTTP " + response.status)
    const data = await response.json()
    if (!/^https:\/\/(?:[a-z0-9-]+\.)*(?:1hanime\.com|nhplayer\.com)\/[^\s?#]+\.mp4(?:\?[^\s]*)?$/i.test(data.url)
      || typeof data.ua !== "string" || /[\r\n]/.test(data.ua)) throw new Error("Ungültige Videoquelle")
    return {
      server: "Default",
      headers: { Referer: "https://nhplayer.com/", Origin: "https://nhplayer.com", "User-Agent": data.ua },
      videoSources: [{ url: data.url, type: "mp4", quality: "auto", subtitles: [] }]
    }
  }
}

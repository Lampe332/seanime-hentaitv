type BackupSeries = { title: string, episodes: { slug: string, number: number }[] }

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

  private displayTitle(title: string) {
    return title.replace(/&(?:#0*38|amp);/gi, "&").replace(/&#0*215;/g, "×")
      .replace(/&(?:apos|#0*39|#x27);/gi, "'").trim()
  }

  // Preserve edition names for ranking. Only relax them for fallback matches.
  private edition(title: string) {
    return this.displayTitle(title).toLowerCase().replace(/×/g, "x")
      .replace(/['`’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
  }

  private key(title: string) {
    const roman: Record<string, string> = { ii: "2", iii: "3", iv: "4", vi: "6" }
    return this.edition(title)
      .replace(/\bthe animation$/, "").trim()
      .replace(/\b(ii|iii|iv|vi)$/, s => roman[s])
      .replace(/\bwo\b/g, "o").replace(/\bseason\b/g, "").replace(/ +/g, " ").trim()
  }

  // Keep source IDs in the cached series and episode identifiers. Existing
  // unprefixed Hentai.tv mappings continue to work unchanged.
  private async backupRequest(path: string) {
    const response = await fetch("http://127.0.0.1:43768/" + path, {
      method: "POST", body: "{}", timeout: 28,
      headers: { "X-Seanime-Provider": "hentaitv", "Content-Type": "application/json" }
    })
    if (!response.ok) throw new Error("Player HTTP " + response.status)
    return await response.json()
  }

  private sourceName(site: string) {
    return site === "hanime" ? "Hanime" : "HentaiOcean"
  }

  private async backupSearch(site: string, title: string, auto: boolean, original: string) {
    const key = this.key(title)
    const spelled = this.edition(title)
    if (!key || key.length < 2) return []
    const compact = key.replace(/ /g, "")
    const beforeSubtitle = this.key(title.split(/\s+[-–—]\s+/)[0])
    const lead = key.split(" ")[0]
    const rows: BackupSeries[] = await this.backupRequest("catalog/" + site)
    const results = []
    for (const row of rows) {
      if (!row.title || !row.episodes?.length) continue
      if (row.title !== title && lead.length >= 3 && !row.title.toLowerCase().includes(lead) && !/[’'`×]/.test(row.title) && !compact.startsWith(row.title.toLowerCase().split(" ")[0])) continue
      const cand = this.key(row.title)
      let rank = 0
      if (row.title.toLowerCase() === title.toLowerCase()) rank = 5
      else if (this.edition(row.title) === spelled) rank = 4
      else if (cand === key) rank = 3
      else if (beforeSubtitle.length >= 18 && cand === beforeSubtitle &&
        /\d/.test(beforeSubtitle) && beforeSubtitle.includes(" ") && /\sova$/i.test(title)) rank = 2
      else if (compact.length >= 7 && cand.replace(/ /g, "") === compact) rank = 2
      else if (!auto && key.length >= 4 && (" " + cand + " ").includes(" " + key + " ")) rank = 1
      if (!rank) continue
      const slug = row.episodes[0].slug
      if (!slug || !this.slug.test(slug)) continue
      const base = site === "hanime" ? "https://hanime.tv/videos/hentai/" : "https://hentaiocean.com/watch/"
      results.push({ id: site + ":" + slug, title: auto ? original : row.title + " [" + this.sourceName(site) + "]",
        url: base + slug, subOrDub: "sub", rank })
    }
    results.sort((x, y) => y.rank - x.rank)
    return results
  }

  private async backupEpisodes(site: string, slug: string) {
    const rows: BackupSeries[] = await this.backupRequest("catalog/" + site)
    const row = rows.find(r => r.episodes.some(e => e.slug === slug))
    if (!row) return []
    const base = site === "hanime" ? "https://hanime.tv/videos/hentai/" : "https://hentaiocean.com/watch/"
    return row.episodes.filter(e => this.slug.test(e.slug) && Number.isInteger(e.number) && e.number >= 0)
      .map(e => ({id: site + ":" + e.slug, number: e.number, url: base + e.slug,
        title: "Episode " + e.number + " · " + this.sourceName(site)}))
  }

  private async backupServer(site: string, slug: string) {
    const hls = site === "hanime"
    const data = await this.backupRequest(site + "/" + slug)
    const valid = hls ? /^https:\/\/hanime\.tv\/[^\s]+$/i : /^https:\/\/w[12]\.hentaiocean\.com\/video\/h264\/[^\s?#/]+\.mp4$/i
    if (typeof data.url !== "string" || !valid.test(data.url) || typeof data.ua !== "string" || /[\r\n]/.test(data.ua))
      throw new Error("Ungültige Videoquelle")
    const origin = hls ? "https://hanime.tv" : "https://hentaiocean.com"
    return { server: this.sourceName(site), headers: {Referer: origin + "/", Origin: origin, "User-Agent": data.ua},
      videoSources: [{url: data.url, type: hls ? "m3u8" : "mp4", quality: "auto", label: this.sourceName(site), subtitles: []}] }
  }

  async search(opts: SearchOptions) {
    return this.searchSources(opts, false)
  }

  private async searchSources(opts: SearchOptions, mainOnly: boolean): Promise<SearchResult[]> {
    if (opts.dub) return []
    const original = (opts.query || "").trim().replace(/\s+/g, " ")
    if (!original) return []
    const auto = !!(opts.media && opts.media.id)
    // The runtime forwards only a subset of AniList synonyms. These releases
    // have unrelated localized names, so compare their site titles explicitly.
    const translations: Record<number, string> = {
      1387: "Night Shift Nurses — Karte",
      1388: "Night Shift Nurses 2",
      1389: "Night Shift Nurses 3",
      3478: "Consenting Adultery",
      154650: "Sazanami Soushi ni Junketsu wo Sasagu",
      164240: "Kunoichi Ryoujokuden Ajisai"
    }
    const translated = auto ? translations[opts.media.id] : undefined
    const q = translated || original
    const edition = this.edition(q)
    const key = this.key(q)
    const main = this.key(q.split(/[:：~～]/)[0])
    // A time in the subtitle (e.g. "24 Ji") is not a season number.
    const wanted = key.replace(/\b\d{1,2} ji\b/g, "").match(/(?:^| )(\d{1,2})(?: |$)/)
    const seen = new Set<string>()
    const results: {id: string, title: string, url: string, subOrDub: string, score: number}[] = []
    const queries = [q]
    const stem = key.split(" ").slice(0, 3).join(" ")
    // The site can interpret "Title 3" as the third episode of season one.
    if (key && (wanted || /the animation$/i.test(q))) queries.unshift(key.replace(/ /g, "-"))
    if (main && main !== key && main.length >= 4) queries.push(main)
    if (key.length >= 8 && key.split(" ").length === 2) queries.push(key.replace(/ /g, ""))
    if (stem.length >= 8 && stem !== key) queries.push(stem)
    const short = key.split(" ").slice(0, 2).join(" ")
    if (short.length >= 4) queries.push(short)
    if (key) queries.push(key)
    let mainError: any
    const tried = new Set<string>()
    let fullPage = false
    for (const query of queries) {
      if (tried.has(query.toLowerCase()) || tried.size >= 3) continue
      tried.add(query.toLowerCase())
      let videos: SiteVideo[]
      try { videos = await this.videos(query) } catch (e) { mainError = e; break }
      if (videos.length >= 40) fullPage = true
      for (const v of videos) {
        const id = v.titleSlug || v.slug
        if (!id || !this.slug.test(id) || seen.has(id)) continue
        seen.add(id)
        const title = this.displayTitle(v.title || id)
        const cand = this.key(title)
        const n = cand.match(/(?:^| )(\d{1,2})(?: |$)/)
        const candidateMain = this.key(title.split(/[:：~～]/)[0])
        const volumeZero = main.endsWith(" rei") && main.split(" ").length >= 3 &&
          candidateMain === main.slice(0, -4) + " zero" && main !== key && candidateMain !== cand
        const abbreviated = cand === stem && cand.length >= 10 && key.startsWith(cand + " de ")
        const truncated = cand.length >= 16 && cand.split(" ").length >= 3 &&
          key.startsWith(cand + " ") && !/\b(specials?|bonus|extra|ova|part|movie|season)\b/.test(edition.slice(cand.length))
        const mainOnly = cand === main && main !== key &&
          !/\b(specials?|bonus|extra|ova|part|movie|season)\b/.test(edition.slice(main.length))
        let score = 0
        if (edition && this.edition(title) === edition) score = 110
        else if (key && cand === key) score = 100
        else if (key.length >= 8 && cand.replace(/ /g, "") === key.replace(/ /g, "")) score = 98
        else if (key && cand === key + " 1") score = 95
        else if (mainOnly && !wanted) score = 90
        else if (truncated && !wanted) score = 92
        else if (volumeZero || abbreviated) score = 91
        else if (cand.length >= 5 && (key.startsWith(cand + " ") || cand.startsWith(key + " "))) score = 65
        else if (short && cand.startsWith(short + " ")) score = 50
        if (auto && key) {
          if (translated && score < 98) continue
          if (wanted && (!n || n[1] !== wanted[1])) continue
          if (!wanted && n && n[1] !== "1") continue
          if (score === 50 && key.split(" ").length > 4 &&
              !key.split(" ").slice(2).some(w => w.length >= 4 && cand.split(" ").includes(w))) continue
          if (!score && key.split(" ").filter(w => w.length >= 3 && cand.split(" ").includes(w)).length < 2) continue
        }
        results.push({ id, title, score, subOrDub: "sub", url: this.base + "/series/" + id })
      }
      if (results.some(x => x.score >= 90) || (!auto && results.length)) break
    }
    // A broad site search is capped. Accept a direct hit only when the title
    // and canonical URL are both confirmed by the site's structured data.
    const exactSlug = edition.replace(/ /g, "-")
    if (fullPage && this.slug.test(exactSlug) && !seen.has(exactSlug) &&
        !results.some(x => x.score === 110)) {
      try {
        const url = this.base + "/series/" + exactSlug
        const html = await (await this.page("/series/" + exactSlug)).text()
        const ld = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i)
        if (ld) {
          const data = JSON.parse(ld[1])
          const item = (Array.isArray(data) ? data : [data]).find(x =>
            x && x["@type"] === "TVSeries" && x.url === url && typeof x.name === "string" &&
            this.edition(x.name) === edition && Number(x.numberOfEpisodes) > 0)
          if (item) results.push({id: exactSlug, url, title: this.displayTitle(item.name), subOrDub: "sub", score: 110})
        }
      } catch (_) { /* Keep the search results if the direct page is unavailable. */ }
    }
    // Prefer the canonical series when a separate episode shares its name.
    const tie = (id: string) => {
      if (id === edition.replace(/ /g, "-")) return 2
      if (/-episode-\d+-\d+$/.test(id)) return 0
      return 1
    }
    results.sort((a, b) => b.score - a.score || tie(b.id) - tie(a.id))
    // Pass the verified alias to Seanime's title matcher for shortened catalog titles.
    if (auto && results.length && results[0].score >= 90) return [{id: results[0].id, title: original, url: results[0].url, subOrDub: "sub"}]
    // Search the backups only when the primary source has no convincing match.
    // An exact title beats loose suggestions, regardless of where it was found.
    if (mainOnly) return []
    const partialMain = !auto && results.some(x => (" " + this.key(x.title) + " ").includes(" " + key + " "))
    if (!results.some(x => x.score >= 90) && !partialMain) {
      // Seanime may query the Romaji title before the English one. Check
      // both on the primary before returning a localized backup match.
      if (auto && !translated) {
        const other = [opts.media.romajiTitle, opts.media.englishTitle]
          .find(t => t && this.edition(t) !== edition)
        if (other) {
          const primary = await this.searchSources({...opts,query:other}, true)
          if (primary.length) return primary
        }
      }
      let partial: SearchResult[] = []
      for (const site of ["hanime","ocean"]) {
        try {
          const found = await this.backupSearch(site, q, auto, original)
          const clean = found.map(x => ({id:x.id, title:x.title, url:x.url, subOrDub:"sub" as const}))
          if (found.length && found[0].rank >= 2) return auto ? clean.slice(0,1) : clean
          if (found.length && !partial.length) partial = clean
        } catch (_) { /* A failed index must not prevent trying the next source. */ }
      }
      if (partial.length) return partial
      if (mainError && !results.length) throw mainError
    }
    const counts = new Map<string, number>()
    for (const x of results) counts.set(x.title, (counts.get(x.title) || 0) + 1)
    const visible = auto || !key ? results : results.filter(x => x.score > 0 ||
      this.key(x.title).replace(/ /g, "").includes(key.replace(/ /g, "")))
    return visible.map(x => ({
      id: x.id, url: x.url, subOrDub: x.subOrDub,
      title: !auto && (counts.get(x.title) || 0) > 1 ? x.title + " [" + x.id + "]" : x.title
    }))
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
    const backup = (id || "").match(/^(hanime|ocean):([a-zA-Z0-9][a-zA-Z0-9_-]{0,299})$/)
    if (backup) return this.backupEpisodes(backup[1],backup[2])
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

  private async alternateEpisode(title: string, number: number, sites: string[]) {
    if (!title || !Number.isInteger(number)) return undefined
    for (const site of sites) {
      try {
        const rows: BackupSeries[] = await this.backupRequest("catalog/" + site)
        const key = this.key(title)
        const matching = rows.filter(r => this.key(r.title) === key)
        const exact = matching.filter(r => this.edition(r.title) === this.edition(title))
        const candidates = exact.length ? exact : matching
        if (candidates.length !== 1) continue
        const item = candidates[0].episodes.find(e => e.number === number)
        if (item && this.slug.test(item.slug)) return await this.backupServer(site, item.slug)
      } catch (_) { /* Try the next site, preserving the original error. */ }
    }
    return undefined
  }

  async findEpisodeServer(episode: EpisodeDetails, _server: string) {
    const backup = (episode.id || "").match(/^(hanime|ocean):([a-zA-Z0-9][a-zA-Z0-9_-]{0,299})$/)
    if (backup) {
      try { return await this.backupServer(backup[1],backup[2]) }
      catch (err) {
        if (backup[1] === "hanime") {
          const rows: BackupSeries[] = await this.backupRequest("catalog/hanime")
          const row = rows.find(r => r.episodes.some(e => e.slug === backup[2] && e.number === episode.number))
          const alternative = row && await this.alternateEpisode(row.title,episode.number,["ocean"])
          if (alternative) return alternative
        }
        throw err
      }
    }
    if (!episode.id || !this.slug.test(episode.id)) throw new Error("Ungültige Episode")
    // These specific uploads have returned valid MP4 headers but failed H.264
    // decoding after a seek. A range probe alone cannot detect damaged frames.
    // Hanime numbers the second season compilation as 2, Hentai.tv as 1.
    if (episode.number === 1) {
      const replacements: Record<string, string> = {
        "consenting-adultery-episode-1": "consenting-adultery-1",
        "yubisaki-kara-honki-no-netsujou-2-koibito-wa-shouboushi-season-2":
          "yubisaki-kara-honki-no-netsujou-koibito-wa-shouboushi-season-2"
      }
      if (Object.prototype.hasOwnProperty.call(replacements, episode.id)) {
        try { return await this.backupServer("hanime", replacements[episode.id]) }
        catch (_) { /* Keep the original available if the alternate is offline. */ }
      }
    }
    const alias = episode.id.match(/^(.+)-episode-(\d+)$/)
    const fallback = () => alias && Number(alias[2]) === episode.number
      ? this.alternateEpisode(alias[1].replace(/-/g, " "), episode.number, ["hanime","ocean"])
      : undefined
    let page
    try { page = await this.page("/hentai/" + episode.id) }
    catch (e) {
      const alternative = await fallback()
      if (alternative) return alternative
      throw e
    }
    const html = await page.text()
    const m = html.match(/<iframe\b[^>]*\bsrc=["']https:\/\/nhplayer\.com\/v\/([a-zA-Z0-9_-]{5,80})\/?["']/i)
      || html.match(/"embedUrl"\s*:\s*"https:\/\/nhplayer\.com\/v\/([a-zA-Z0-9_-]{5,80})\/?"/)
    if (!m) {
      const alternative = await fallback()
      if (alternative) return alternative
      throw new Error("Kein unterstützter Player auf der Episodenseite")
    }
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
    if (!response.ok) {
      const alternative = response.status !== 429 && await fallback()
      if (alternative) return alternative
      throw new Error("Hentai.tv Player HTTP " + response.status)
    }
    const data = await response.json()
    if (!/^https:\/\/(?:[a-z0-9-]+\.)*(?:1hanime\.com|nhplayer\.com)\/[^\s?#]+\.mp4(?:\?[^\s]*)?$/i.test(data.url)
      || typeof data.ua !== "string" || /[\r\n]/.test(data.ua)) throw new Error("Ungültige Videoquelle")
    // Probe through Seanime's HTTP client. A transport error alone is
    // inconclusive. Switch only for a definite rejection of this media URL.
    if (alias && Number(alias[2]) === episode.number) {
      let status = 0
      try {
        const probe = await fetch(data.url, { headers: {
          Range: "bytes=0-511", Referer: "https://nhplayer.com/",
          Origin: "https://nhplayer.com", "User-Agent": data.ua
        }, timeout: 5 })
        status = probe.status
      } catch (_) {}
      if ([403,404,410].includes(status)) {
        const alternative = await fallback()
        if (alternative) return alternative
      }
    }
    return {
      server: "Default",
      headers: { Referer: "https://nhplayer.com/", Origin: "https://nhplayer.com", "User-Agent": data.ua },
      videoSources: [{ url: data.url, type: "mp4", quality: "auto", subtitles: [] }]
    }
  }
}

import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname } from "node:path"

process.chdir(dirname(fileURLToPath(import.meta.url)))
const text = p => readFileSync(p, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")
const version = text("helper/HentaiTV.csproj").match(/<Version>(\d+\.\d+\.\d+)<\/Version>/)?.[1]
if (!version) throw new Error("Missing version")
const manifest = {
  id: "hentaitv", name: "Hentai.tv", version,
  manifestURI: "",
  language: "typescript", type: "onlinestream-provider",
  description: "18+ · Hentai.tv → HentaiHaven → Hanime → HentaiOcean. Manual build. Requires the matching Windows x64 helper. Unofficial.",
  author: "Nick", lang: "en", website: "https://hentai.tv/",
  icon: "https://raw.githubusercontent.com/Lampe332/seanime-hentaitv/5841e9d4834c9c085b5b04481c72ca578bc16eb7/assets/icon.png",
  readme: "https://github.com/Lampe332/seanime-hentaitv#readme",
  notes: "For adults only. Select Hentai.tv in Online Streaming and choose Sub. The manual edition requires the matching Windows helper.",
  payload: text("provider.ts")
}
mkdirSync("dist", {recursive:true})
writeFileSync("dist/hentaitv.json", JSON.stringify(manifest, null, 2) + "\n")
console.log("Generated provider for bundling")

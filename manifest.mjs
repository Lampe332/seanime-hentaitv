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
  description: "18+ · Hentai.tv → Hanime → HentaiOcean. Manual build. Requires the matching Windows x64 helper. Unofficial.",
  author: "Nick", lang: "en", website: "https://hentai.tv/",
  icon: "data:image/png;base64," + readFileSync("assets/icon.png").toString("base64"),
  payload: text("provider.ts")
}
mkdirSync("dist", {recursive:true})
writeFileSync("dist/hentaitv.json", JSON.stringify(manifest, null, 2) + "\n")
console.log("Generated provider for bundling")

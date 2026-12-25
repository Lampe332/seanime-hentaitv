import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname } from "node:path"

process.chdir(dirname(fileURLToPath(import.meta.url)))
const text = p => readFileSync(p, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")
const version = text("helper/HentaiTV.csproj").match(/<Version>(\d+\.\d+\.\d+)<\/Version>/)?.[1]
if (!version) throw new Error("Missing version")
const repository = process.argv[2] || ""
if (repository && !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repository)) throw new Error("Expected owner/repository")
const manifest = {
  id: "hentaitv", name: "Hentai.tv", version,
  manifestURI: repository ? "https://github.com/" + repository + "/releases/latest/download/hentaitv.json" : "",
  language: "typescript", type: "onlinestream-provider",
  description: "Unofficial 18+ streaming provider for Hentai.tv. Requires HentaiTV.exe on the Windows x64 Seanime server.",
  author: "Nick", lang: "en", website: "https://hentai.tv/",
  icon: "data:image/png;base64," + readFileSync("assets/icon.png").toString("base64"),
  payload: text("provider.ts")
}
mkdirSync("dist", {recursive:true})
writeFileSync("dist/hentaitv.json", JSON.stringify(manifest, null, 2) + "\n")
console.log(manifest.manifestURI || "Local manifest")

import fs from "node:fs"
import {fileURLToPath} from "node:url"
process.chdir(fileURLToPath(new URL("../",import.meta.url)))
const repo=process.argv[2]||""
if(repo && !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repo)) throw Error("Invalid repository")
const provider=JSON.parse(fs.readFileSync("dist/hentaitv.json","utf8"))
const version=provider.version
const source=provider.payload.replaceAll("127.0.0.1:43768","127.0.0.1:43769").replace("HentaiTV.exe auf dem Seanime-PC starten und erneut laden.","Hentai.tv Auto-Start in Seanime aktivieren und neu laden.")
if(source===provider.payload || source.includes("43768")) throw Error("Unexpected provider port")
const managed={...provider,id:"hentaitv-managed",manifestURI:"",payload:source,description:"18+ · Hentai.tv, Hanime and HentaiOcean. Managed by Hentai.tv Auto-Start."}
const names=["HentaiTV.dll","HentaiTV.runtimeconfig.json","HentaiTV.deps.json","Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll"]
const files=Object.fromEntries(names.map(n=>[n,fs.readFileSync("dist/managed/"+n).toString("base64")]))
for(const name of ["WebView2-LICENSE.txt","WebView2-NOTICE.txt","NOTICE.md"])files[name]=fs.readFileSync("dist/package/"+name).toString("base64")
const root="$CONFIG/Seanime/HentaiTV/"+version
const paths=[root,...Object.keys(files).map(n=>root+"/"+n),"$CONFIG/Seanime/extensions/hentaitv-managed.json"]
const payload=fs.readFileSync("bundle/launcher.js","utf8").replaceAll("\r\n","\n")
 .replace('"__VERSION__"',JSON.stringify(version))
 .replace("__PROVIDER__",()=>JSON.stringify(JSON.stringify(managed)))
 .replace("__FILES__",()=>JSON.stringify(files))
const id="hentaitv-bundle"
const output={
 id,name:"Hentai.tv Auto-Start",version,language:"javascript",type:"plugin",
 manifestURI:repo?"https://github.com/"+repo+"/releases/latest/download/"+id+".json":"",
 icon:provider.icon,author:provider.author,lang:"en",website:provider.website,
 description:"18+ · Installs the bundled Hentai.tv provider and .NET helper. Starts the helper with Seanime and stops it when the plugin is unloaded. Windows x64 only.",
 plugin:{version:"1",permissions:{scopes:["system","extensions"],allow:{
  readPaths:["$CONFIG/",...paths],writePaths:paths,
  networkAccess:{allowedDomains:["http://127.0.0.1:43769/session"]},
  commandScopes:[{description:"Start the bundled Hentai.tv helper with the .NET desktop runtime",
   command:"C:/Program Files/dotnet/dotnet.exe",args:[{value:"exec"},
    {validator:"(?i)^[a-z]:/Users/[^/\\\\]+/AppData/Roaming/Seanime/HentaiTV/"+version.replaceAll(".","\\.")+"/HentaiTV\\.dll$"},{value:"--seanime"}]}]
 }}},payload
}
fs.writeFileSync("dist/"+id+".json",JSON.stringify(output,null,2)+"\n")
const {payload:omit,...listing}=output
if(repo)fs.writeFileSync("dist/marketplace.json",JSON.stringify([listing],null,2)+"\n")
console.log("Bundle:",version,Buffer.byteLength(payload),"bytes")

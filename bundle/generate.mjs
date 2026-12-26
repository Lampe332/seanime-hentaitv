import fs from "node:fs"
import {createHash} from "node:crypto"
import {fileURLToPath} from "node:url"
process.chdir(fileURLToPath(new URL("../",import.meta.url)))
const repo=process.argv[2]||""
if(repo && !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repo)) throw Error("Invalid repository")
const provider=JSON.parse(fs.readFileSync("dist/hentaitv.json","utf8"))
const version=provider.version
if(!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Invalid helper version")
const source=provider.payload.replaceAll("127.0.0.1:43768","127.0.0.1:43769").replace("HentaiTV.exe auf dem Seanime-PC starten und erneut laden.","Hentai.tv Auto-Start in Seanime aktivieren und neu laden.")
if(source===provider.payload || source.includes("43768") || source.includes("HentaiTV.exe") || !source.includes("127.0.0.1:43769")) throw Error("Invalid managed provider configuration")
const managed={...provider,id:"hentaitv-managed",manifestURI:"",payload:source,description:"18+ · Stream from Hentai.tv, HentaiHaven, Hanime and HentaiOcean. Choose Sub in Online Streaming.",
 notes:"Playback provider for Windows x64. Select Hentai.tv under Online Streaming → Sub.\nMissing or unavailable episodes are checked on HentaiHaven, Hanime, then HentaiOcean. Search for haven: followed by a title to select HentaiHaven directly. If the wrong series appears, search by the original title and select it manually.\nKeep Hentai.tv Auto-Start enabled. It runs the local player helper and updates this provider. No separate installation is needed."}
const names=["HentaiTV.exe","HentaiTV.exe.config","Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll"]
const files=Object.fromEntries(names.map(n=>[n,fs.readFileSync("dist/managed/"+n).toString("base64")]))
// Only distribute the reviewed Microsoft bootstrapper. The helper must request
// separate user consent and verify Authenticode before opening its UI.
const installerName="MicrosoftEdgeWebview2Setup.exe"
const installer=fs.readFileSync("dist/managed/"+installerName)
if(createHash("sha256").update(installer).digest("hex")!=="63e5bf691a7ef836950a28ab98dca63a0572bdadabe15a69588e61cf7f1812a1")
  throw Error("Unrecognized Microsoft installer")
files[installerName]=installer.toString("base64")
for(const name of ["WebView2-LICENSE.txt","WebView2-NOTICE.txt","NOTICE.md"])files[name]=fs.readFileSync("dist/package/"+name).toString("base64")
const root="$CONFIG/Seanime/HentaiTV/"+version
// Seanime 3.10.5 uses doublestar.Match. Group only literal file names. No
// wildcard on the version directory, the extensions directory or AppData.
const namesAllowed=Object.keys(files)
if(!namesAllowed.every(name=>/^[A-Za-z0-9_.-]+$/.test(name))) throw Error("Unexpected helper file name")
const paths=[root+"/{"+namesAllowed.join(",")+"}","$CONFIG/Seanime/extensions/hentaitv-managed.json"]
// Seanime compares the command name literally, without expanding $CONFIG.
// Use one fixed, reviewable command. No input from the web or user is interpolated.
const command="C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe"
const digest=createHash("sha256").update(Buffer.from(files["HentaiTV.exe"],"base64")).digest("hex")
const script=[
  "$ErrorActionPreference='Stop'",
  "$dir=$env:APPDATA+'\\Seanime\\HentaiTV\\"+version+"'",
  "$exe=$dir+'\\HentaiTV.exe'",
  "$hash=[Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($exe))",
  "if ([BitConverter]::ToString($hash).Replace('-','') -ne '"+digest+"') {exit 20}",
  "$start=[Diagnostics.ProcessStartInfo]::new($exe,'--seanime')",
  "$start.WorkingDirectory=$dir",
  "$start.UseShellExecute=$false",
  "$p=[Diagnostics.Process]::Start($start)",
  "if ($p.WaitForExit(2500)) {exit $p.ExitCode}"
].join("; ")
const args=["-NoProfile","-NonInteractive","-Command",script]
const session="http://127.0.0.1:43769/session/"+version
const payload=fs.readFileSync("bundle/launcher.js","utf8").replaceAll("\r\n","\n")
 .replace('"__VERSION__"',JSON.stringify(version))
 .replace("__LAUNCH__",()=>JSON.stringify([command,...args]))
 .replace("__SESSION__",()=>JSON.stringify(session))
 .replace("__PROVIDER__",()=>JSON.stringify(JSON.stringify(managed)))
 .replace("__FILES__",()=>JSON.stringify(files))
const id="hentaitv-bundle"
const output={
 id,name:"Hentai.tv Auto-Start",version,language:"javascript",type:"plugin",
 manifestURI:repo?"https://github.com/"+repo+"/releases/latest/download/"+id+".json":"",
 icon:provider.icon,author:provider.author,lang:"en",website:"https://github.com/Lampe332/seanime-hentaitv",
 readme:provider.readme,
 notes:"Windows x64 · 18+\nThis plugin starts the player helper with Seanime and stops it when the server exits. It installs the matching Hentai.tv streaming provider.\nChoose Allow when Seanime asks to enable Hentai.tv after installation or an update. Select Online Streaming → Sub → Hentai.tv.\nThe helper works locally on port 43769. WebView2 setup asks separately only if the runtime is missing.",
 description:"18+ · Installs the streaming provider and starts its Windows helper. Choose Allow to enable Hentai.tv.",
 plugin:{version:"1",permissions:{scopes:["system","extensions"],allow:{
  readPaths:["$CONFIG/",...paths],writePaths:[root,...paths],
  networkAccess:{allowedDomains:[session]},
  commandScopes:[{
   description:"Check the helper and start it with Seanime.",
   command,args:args.map(value=>({value}))
  }]
 }}},payload
}
fs.writeFileSync("dist/"+id+".json",JSON.stringify(output,null,2)+"\n")
const {payload:omit,...listing}=output
if(repo)fs.writeFileSync("dist/marketplace.json",JSON.stringify([listing],null,2)+"\n")
console.log("Bundle:",version,Buffer.byteLength(payload),"bytes")

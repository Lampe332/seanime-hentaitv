import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import path from "node:path"
import {createHash} from "node:crypto"

// Run our own generated bundle with in-memory substitutes, never system commands.
const m=JSON.parse(fs.readFileSync("dist/hentaitv-bundle.json","utf8"))
assert.equal(m.type,"plugin")
assert.equal(m.isDevelopment,undefined)
const allow=m.plugin.permissions.allow
const store=new Map()
const calls=[],messages=[],enabled=[],posts=[],writes=[],success=[],info=[]
const config="C:/Users/Test Name/AppData/Roaming"
function permitted(paths,key){
  return paths.some(pattern=>{
    const x=pattern.replace("$CONFIG",config)
    const group=x.match(/^(.+\/)\{([A-Za-z0-9._,-]+)\}$/)
    return group ? group[2].split(",").some(name=>group[1]+name===key) : x===key
  })
}
const commands=allow.commandScopes
assert.equal(commands.length,1)
const fixed=commands[0]
assert.equal(fixed.command,"C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe")
assert(fixed.args.every(arg=>Object.keys(arg).join()==="value" && typeof arg.value==="string"))
assert.equal(fixed.args.length,4)
assert.deepEqual(fixed.args.slice(0,3).map(x=>x.value),["-NoProfile","-NonInteractive","-Command"])
const hash=createHash("sha256").update(fs.readFileSync("dist/managed/HentaiTV.exe")).digest("hex")
const script=fixed.args[3].value
assert(script.includes(hash) && script.includes("SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($exe))"))
assert(script.includes("\\Seanime\\HentaiTV\\"+m.version+"'"))
assert(script.includes("ProcessStartInfo]::new($exe,'--seanime')"))
assert(script.includes("$start.UseShellExecute=$false"))
assert(!/executionpolicy|encodedcommand|invoke-expression|https?:|[\r\n]/i.test(script))
assert(!m.payload.toLowerCase().includes("dotnet.exe"))
assert.deepEqual(allow.networkAccess.allowedDomains,["http://127.0.0.1:43769/session/"+m.version])
assert.ok(!m.payload.includes("cmd.exe"))
async function mock(options={}){
 const timers=[]
 const ui={
  toast:{error:s=>messages.push(s),success:s=>success.push(s),info:s=>info.push(s)},
  extensions:{enable:async id=>{assert.equal(id,"hentaitv-managed");assert.equal(JSON.parse(store.get(config+"/Seanime/extensions/"+id+".json")).version,m.version);enabled.push(id);if(options.deny)throw Error("prompt denied")}},
  setInterval:(cb,ms)=>timers.push({cb,ms}),setTimeout:(cb,ms)=>timers.push({cb,ms})
 }
 const bindings={
  Buffer,
  $ui:{register:func=>func(ui)},
  $os:{
   platform:options.platform || "windows",arch:"amd64",
   configDir:()=>config,
   O_CREATE:1, O_WRONLY:2, O_EXCL:4,
   openFile(key,flags){
    assert.equal(flags,7)
    assert.ok(permitted(allow.writePaths,key))
    if(store.has(key)) throw Error("Already exists")
    store.set(key,Buffer.alloc(0))
    return {close(){}}
   },
   readFile(key){
    assert.ok(permitted(allow.readPaths,key))
    if(!store.has(key) || options.unreadable===key)throw Error("Fichier introuvable")
    return store.get(key)
   },
   writeFile(key,data){
    assert.ok(permitted(allow.writePaths,key))
    writes.push(key)
    store.set(key,Buffer.from(data))
   },
   mkdirAll:key=>assert.ok(permitted(allow.writePaths,key))
  },
  $filepath:{toSlash:x=>x,base:x=>path.basename(x)},
  $osExtra:{asyncCmd(command,...args){
    assert.equal(command,commands[0].command)
    assert.deepEqual(args,fixed.args.map(x=>x.value))
    assert.ok(store.has(config+"/Seanime/HentaiTV/"+m.version+"/HentaiTV.exe"))
    return {run:cb=>{
      if(options.noRuntime)throw Error("blocked launcher")
      calls.push(args)
      if(options.exit)cb(null,null,options.exit)
    }}
  }},
  fetch:async (url,request)=>{
   assert.deepEqual(allow.networkAccess.allowedDomains,[url])
   assert.equal(request.method,"POST")
   posts.push(url)
   assert.equal(request.headers["X-Seanime-Provider"],"hentaitv")
   return {status:options.responses?.shift() || options.status || 204}
  }
 }
 vm.runInNewContext(m.payload+"\ninit()",bindings,{timeout:6000})
 for(let i=0;i<(options.ticks||2);i++){
  if(timers.length)timers[i%timers.length].cb()
  await new Promise(r=>setImmediate(r))
 }
}
await mock()
assert.deepEqual(messages,[])
assert.equal(calls.length,1)
assert.deepEqual(enabled,["hentaitv-managed"])
assert.equal(success.length,1)
assert.deepEqual(m.plugin.permissions.scopes,["system","extensions"])
assert(m.payload.includes("ctx.extensions.enable(providerId)"))
assert.equal(allow.readPaths[0],"$CONFIG/")
assert.equal(allow.readPaths.length,3)
assert.equal(allow.writePaths.length,3)
assert(!allow.writePaths.includes("$CONFIG/"))
for (const paths of [allow.readPaths,allow.writePaths]) {
  assert(paths.every(p=>!p.includes("*")))
  for(const denied of ["/Seanime/extensions/other.json","/Seanime/HentaiTV/"+m.version+"/other.exe","/Seanime/HentaiTV/0.0.1/HentaiTV.exe"])
    assert(!permitted(paths,config+denied))
}
const id=config+"/Seanime/extensions/hentaitv-managed.json"
// Neither first install nor updates may introduce a legacy provider.
const extensionRoot=config+"/Seanime/extensions/"
const extensionFiles=keys=>keys.filter(p=>p.startsWith(extensionRoot))
assert.deepEqual(extensionFiles([...store.keys()]),[id])
assert.deepEqual(extensionFiles(allow.writePaths.map(p=>p.replace("$CONFIG",config))),[id])
const provider=JSON.parse(store.get(id))
assert.equal(provider.type,"onlinestream-provider")
assert.equal(provider.id,"hentaitv-managed")
assert.ok(provider.payload.includes("127.0.0.1:43769"))
assert.ok(!provider.payload.includes("43768"))
for(const [p,bytes] of store){
 if(p===id)continue
 const file=path.basename(p)
 const origin=file.endsWith(".txt")||file.endsWith(".md")?"package":"managed"
 assert(bytes.equals(fs.readFileSync("dist/"+origin+"/"+file)))
}
assert.equal(store.size,10)
writes.length=0
await mock()
assert.deepEqual(messages,[])
assert.deepEqual(writes,[])
assert.equal(enabled.length,1)
assert.equal(calls.length,2)
assert(posts.length>=2)
assert(!provider.payload.includes("HentaiTV.exe"))
assert.equal(provider.manifestURI,"")
assert.equal(provider.icon,m.icon)
for(const item of [m,provider]){
 assert.match(item.icon,/^https:\/\/raw\.githubusercontent\.com\/.+\.png$/)
 assert.match(item.readme,/^https:\/\/github\.com\/Lampe332\/seanime-hentaitv/)
 assert.ok(item.notes.length>100 && item.notes.includes("Online Streaming"))
}
assert.notEqual(m.notes,provider.notes)
fs.writeFileSync("dist/hentaitv-managed.json",store.get(id))
assert.equal(provider.version,m.version)
const setup=config+"/Seanime/HentaiTV/"+m.version+"/MicrosoftEdgeWebview2Setup.exe"
assert.equal(createHash("sha256").update(store.get(setup)).digest("hex"),"63e5bf691a7ef836950a28ab98dca63a0572bdadabe15a69588e61cf7f1812a1")
const exe=[...store.keys()].find(k=>k.endsWith("/HentaiTV.exe"))
// A WinForms NotifyIcon reference would restore the old Windows tray entry.
assert(!store.get(exe).includes(Buffer.from("NotifyIcon\0")), "Bundled helper must not include a tray icon")
store.set(exe,Buffer.from("corrupt"))
await mock()
assert.deepEqual(writes,[exe])
assert(store.get(exe).equals(fs.readFileSync("dist/managed/HentaiTV.exe")))
assert.equal(enabled.length,1)
writes.length=0
await mock({unreadable:exe})
assert.match(messages.pop(),/Cannot read or create/)
assert.deepEqual(writes,[])
assert.equal(calls.length,3)
await mock({platform:"linux"})
assert.match(messages.pop(),/Windows x64/)
store.delete(id)
await mock({noRuntime:true})
assert.match(messages.pop(),/PowerShell/)
await mock({exit:20})
assert.match(messages.pop(),/verification failed/)
for(const code of [41,42,43,44,45,46,47]){
 await mock({status:500+code})
 assert(!store.has(id))
 assert.match(messages.pop(),/WebView2|Microsoft/)
}
await mock({status:202,ticks:181})
assert.match(messages.pop(),/timed out/)
assert(!store.has(id))
await mock({status:403,ticks:14})
assert.equal(messages.length,1)
assert.match(messages.pop(),/port 43769/)
assert(!store.has(id))
assert.equal(enabled.length,1)
await mock({deny:true,ticks:8,responses:[202,202,202,204]})
assert.equal(enabled.length,2)
assert.match(info.at(-1),/not activated/)
assert.equal(success.length,1)
await mock()
assert.equal(enabled.length,2)
store.set(id,Buffer.from(JSON.stringify({...provider,version:"2.5.1"})))
writes.length=0
await mock({ticks:8})
assert.deepEqual(enabled,Array(3).fill("hentaitv-managed"))
assert.equal(success.length,2)
await mock()
assert.equal(enabled.length,3)
assert.equal(messages.length,0)
assert.deepEqual(writes,[id])
assert.deepEqual(extensionFiles([...store.keys()]),[id])
console.log("Bundle tests passed: installation, permissions, integrity, repair, activation, restart and failure handling")

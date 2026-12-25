import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import path from "node:path"

// Run our own generated bundle with in-memory substitutes, never system commands.
const m=JSON.parse(fs.readFileSync("dist/hentaitv-bundle.json","utf8"))
assert.equal(m.type,"plugin")
assert.equal(m.isDevelopment,undefined)
const allow=m.plugin.permissions.allow
const store=new Map()
const calls=[],messages=[],enabled=[],posts=[],writes=[]
const config="C:/Users/Test Name/AppData/Roaming"
function permitted(paths,key){
  return paths.some(x=>x.replace("$CONFIG",config)===key)
}
const commands=allow.commandScopes
assert.equal(commands.length,1)
assert.ok(!m.payload.includes("powershell"))
assert.ok(!m.payload.includes("cmd.exe"))
function mock(){
 const timers=[]
 const ui={
  toast:{error:s=>messages.push(s),success:()=>{},info:()=>{}},
  extensions:{enable:async id=>enabled.push(id)},
  setInterval:(cb,ms)=>timers.push({cb,ms}),setTimeout:(cb,ms)=>timers.push({cb,ms})
 }
 const bindings={
  Buffer,
  $ui:{register:func=>func(ui)},
  $os:{
   platform:"windows",arch:"amd64",
   configDir:()=>config,
   readFile(key){
    assert.ok(permitted(allow.readPaths,key))
    if(!store.has(key))throw Error("The system cannot find the file specified.")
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
    assert.equal(args.length,3)
    assert.equal(args[0],"exec")
    const allowed=new RegExp(commands[0].args[1].validator.replace("(?i)",""),"i")
    assert(allowed.test(args[1]))
    assert(!allowed.test(args[1].replace("HentaiTV.dll","other.dll")))
    assert(!allowed.test(args[1]+" --another-argument"))
    assert.equal(args[2],"--seanime")
    assert.ok(store.has(args[1]))
    return {run:()=>calls.push(args)}
  }},
  fetch:async (url,request)=>{
   assert.deepEqual(allow.networkAccess.allowedDomains,[url])
   assert.equal(request.method,"POST")
   posts.push(url)
   return {status:204}
  }
 }
 vm.runInNewContext(m.payload+"\ninit()",bindings,{timeout:6000})
 for(const {cb} of timers)cb()
}
mock()
assert.deepEqual(messages,[])
assert.equal(calls.length,1)
assert.equal(enabled[0],"hentaitv-managed")
const id=config+"/Seanime/extensions/hentaitv-managed.json"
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
mock()
assert.deepEqual(messages,[])
assert.deepEqual(writes,[])
assert.equal(enabled.length,1)
assert.equal(calls.length,2)
assert(posts.length>=2)
console.log("Bundle tests passed: permissions, byte integrity, activation, restart and session endpoint")

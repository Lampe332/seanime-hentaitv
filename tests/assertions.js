const assert=require('node:assert/strict')
const p=new Provider()
p.backupRequest=async()=>[]
const vids=(...names)=>names.map(title=>({title,titleSlug:title.toLowerCase().replace(/ /g,'-')}))
async function main(){
 p.videos=async()=>vids('Example 3','Example 2','Example 1','Other THE ANIMATION')
 const search=async(query,id=1)=> (await p.search({query,media:{id}})).map(v=>v.id)
 assert.deepEqual(await search('Example'),['example-1'])
 assert.deepEqual(await search('Example II THE ANIMATION'),['example-2'])
 assert.deepEqual(await search('Example 3'),['example-3'])
 assert.deepEqual(await search('Example 4'),[])
 assert.deepEqual(await search('Different THE ANIMATION'),[])
 assert.equal((await search('Example',0)).length,3)
 assert.deepEqual(await p.search({query:'Example',dub:true}),[])
 assert.deepEqual(await search('   '),[])
 assert.deepEqual(await p.findEpisodes('bad/slug'),[])
 await assert.rejects(p.findEpisodeServer({id:'bad/slug'}))
 p.page=async()=>({text:async()=>''})
 p.videos=async()=>[0,1,1,2,5,3,4].map(n=>({titleSlug:'example',slug:'example-episode-'+n,ep:n})).concat([{titleSlug:'example-2',slug:'example-2-episode-8',ep:8}])
 const list=await p.findEpisodes('example')
 assert.deepEqual(list.map(v=>v.number),[0,1,2,3,4,5])
 assert.equal(list[1].id,'example-episode-1')
 const feed='3:'+JSON.stringify({list:await p.videos()})+'\n'
 const tag=s=>'self.__next_f.push([1,'+JSON.stringify(s)+'])'
 const source=tag(feed.slice(0,28))+tag(feed.slice(28))
 assert.equal(p.seriesData(source,'example').length,7)
 p.videos=async()=>vids('Story One Recent Title','Story One Journey','Story One Zero: New Beginnings')
 assert.deepEqual(await search('Story One Journey de Extended Edition'),['story-one-journey'])
 assert.deepEqual(await search('Story One Different Words Entirely'),[])
 p.videos=async()=>[{title:'Story One Zero: New Beginnings',titleSlug:'story-one-zero'}]
 assert.deepEqual(await search('Story One Rei: Hajimari'),['story-one-zero'])
 p.videos=async()=>[1,2,3,4].map(ep=>({ep,titleSlug:'story',slug:'story-episode-'+ep}))
 const partial=(await p.videos()).filter(x=>x.ep!==3)
 p.page=async()=>({text:async()=>'"numberOfEpisodes":4'+tag('1:'+JSON.stringify(partial))})
 assert.deepEqual((await p.findEpisodes('story')).map(x=>x.number),[1,2,3,4])
 p.videos=async()=>{throw Error('offline')}
 assert.deepEqual((await p.findEpisodes('story')).map(x=>x.number),[1,2,4])
 // Editions and singleton uploads can have the same fallback search key.
 const rows = [
   {title: 'Night Voice', slug: 'night-voice-episode-4-2', titleSlug: 'night-voice-episode-4-2'},
   {title: 'Night Voice The Animation', slug: 'night-voice-the-animation-episode-1', titleSlug: 'night-voice-the-animation'},
   {title: 'Night Voice', slug: 'night-voice-episode-1', titleSlug: 'night-voice'}
 ]
 p.videos=async()=>rows
 assert.deepEqual(await search('Night Voice'),['night-voice'])
 assert.deepEqual(await search('Night Voice The Animation'),['night-voice-the-animation'])
 const manual=await p.search({query:'Night Voice',media:{id:0}})
 assert.equal(new Set(manual.map(x=>x.title)).size,3)
 assert.equal(manual[0].id,'night-voice')
 p.videos=async()=>vids('Another Ward','Bad Data','Bad Data II')
 assert.deepEqual(await search('Other Ward'),[])
 assert.deepEqual(await search('Missing Data'),[])
 assert.deepEqual(await search('no-such-test-xyz987623',0),[])
 assert.deepEqual(await search('Bad Data III'),[])
 const literal=(title,id)=>({title,slug:id,titleSlug:id})
 p.videos=async()=>[literal('Light &#038; Shade','light-and-shade'),literal('2&#215;1','2x1')]
 assert.deepEqual(await search('Light & Shade'),['light-and-shade'])
 assert.deepEqual(await search('2×1'),['2x1'])
 p.videos=async()=>[literal('NightShift','nightshift')]
 assert.deepEqual(await search('Night Shift'),['nightshift'])
 p.videos=async()=>[literal('Night Shift Nurses 2','night-shift-nurses-2')]
 assert.deepEqual(await search('Yakin Byoutou Ni',1388),['night-shift-nurses-2'])
 p.videos=async()=>[literal('Night Shift Nurses 3','night-shift-nurses-3')]
 assert.deepEqual(await search('Yakin Byoutou Ni',1388),[])
 const saved=globalThis.fetch
 try {
  let lookups=0
  let media='https://cdn.1hanime.com/demo.mp4?example=1'
  globalThis.fetch=async(url,opts)=>{
   lookups++
   assert.equal(url,'http://127.0.0.1:43768/resolve/Demo_123')
   assert.equal(opts.method,'POST')
   return {ok:true,status:200,json:async()=>({url:media,ua:'TestAgent'})}
  }
  const item={id:'demo-episode-1',url:'https://example.invalid/ignored'}
  p.page=async path=>{
   assert.equal(path,'/hentai/demo-episode-1')
   return {text:async()=>'<iframe src="https://nhplayer.com/v/Demo_123/"></iframe>'}
  }
  const server=await p.findEpisodeServer(item,'Default')
  assert.equal(server.videoSources[0].url,media)
  assert.equal(server.headers['User-Agent'],'TestAgent')
  for(const invalid of ['file:///demo.mp4','https://1hanime.com.example.invalid/demo.mp4','https://example.invalid/demo.mp4','http://cdn.1hanime.com/demo.mp4','https://cdn.1hanime.com/trailer.html']){
   media=invalid
   await assert.rejects(p.findEpisodeServer(item,'Default'),/Videoquelle/)
  }
  p.page=async()=>({text:async()=>'<iframe src="https://other.invalid/v/Demo_123/"></iframe>'})
  await assert.rejects(p.findEpisodeServer(item,'Default'),/Player/)
  assert.equal(lookups,6)
  p.page=async()=>({text:async()=>'<iframe src="https://nhplayer.com/v/Demo_123/"></iframe>'})
  globalThis.fetch=async()=>{throw Error('offline')}
  await assert.rejects(p.findEpisodeServer(item,'Default'),/HentaiTV.exe/)
  globalThis.fetch=async()=>({ok:false,status:504})
  await assert.rejects(p.findEpisodeServer(item,'Default'),/504/)
 } finally { globalThis.fetch=saved }
 // A search that fills the site's page may omit the exact short title.
 const exactPage = { "@type":"TVSeries", name:"EL", url:"https://hentai.tv/series/el", numberOfEpisodes:2 }
 p.videos=async()=>Array.from({length:40},(_,i)=>literal("Other "+i,"other-"+i))
 p.page=async path=>{
   assert.equal(path,'/series/el')
   return {text:async()=>'<script type="application/ld+json">'+JSON.stringify([exactPage])+'</script>'}
 }
 assert.equal((await search("EL",0))[0],"el")
 exactPage.url="https://example.invalid/series/el"
 assert.equal((await search("EL",0)).includes("el"),false)
 exactPage.url="https://hentai.tv/series/el"
 exactPage.name="Wrong"
 assert.equal((await search("EL",0)).includes("el"),false)
 exactPage.name="EL"
 exactPage.numberOfEpisodes=0
 assert.equal((await search("EL",0)).includes("el"),false)
 p.page=async()=>{throw Error('unavailable')}
 assert.equal((await search("EL",0)).length,0)
 p.videos=async()=>[literal("Unrelated Title","unrelated-title"),literal("Example Story Works","example-story-works")]
 assert.deepEqual(await search("Example Story Works: Another 24 Ji"),["example-story-works"])
 assert.deepEqual(await search("Example Story Works 3"),[])
 // Test source order with isolated catalogs, without live network requests.
 const loader = new Provider()
 let calls=[]
 const han=[{title:'Demo Show',episodes:[{slug:'demo-show-1',number:1}]}]
 const sea=[{title:'Demo Show',episodes:[{slug:'demo-1',number:1},{slug:'demo-2',number:2}]}]
 loader.backupRequest=async path=>{
  calls.push(path)
  if(path==='catalog/haven')return []
  if(path==='catalog/hanime')return han
  if(path==='catalog/ocean')return sea
  if(path==='hanime/demo-show-1')return {url:'https://hanime.tv/playlist/sample',ua:'agent'}
  if(path==='ocean/demo-2')return {url:'https://w1.hentaiocean.com/video/h264/demo.mp4',ua:'agent'}
  throw Error('unknown')
 }
 const req={query:'Demo Show',media:{id:42}}
 loader.videos=async()=>vids('Demo Show')
 assert.equal((await loader.search(req))[0].id,'demo-show')
 assert.deepEqual(calls,[])
 loader.videos=async()=>[]
 assert.equal((await loader.search(req))[0].id,'hanime:demo-show-1')
 assert.deepEqual(calls,['catalog/haven','catalog/hanime'])
 calls=[]
 han[0].title='Another Show'
 assert.equal((await loader.search(req))[0].id,'ocean:demo-1')
 assert.deepEqual(calls,['catalog/ocean']) // warm Haven and Hanime indexes
 han[0].title='Demo Show'
 const en=await loader.findEpisodes('ocean:demo-1')
 assert.deepEqual(en.map(e=>e.number),[1,2])
 assert.equal((await loader.findEpisodeServer(en[1],'Default')).videoSources[0].type,'mp4')
 const eh=await loader.findEpisodes('hanime:demo-show-1')
 assert.equal((await loader.findEpisodeServer(eh[0],'Default')).videoSources[0].type,'m3u8')
 assert.deepEqual(await loader.findEpisodes('hanime:invalid/id'),[])
 assert.equal(await loader.alternateEpisode('Demo Show',3,['hanime','ocean']),undefined)
 loader.videos=async q=>q==='Local Title'?vids('Local Title'):[]
 calls=[]
 assert.equal((await loader.search({query:'Demo Show',media:{id:42,romajiTitle:'Demo Show',englishTitle:'Local Title'}}))[0].id,'local-title')
 assert.deepEqual(calls,[])
 loader.catalogs.clear()
 const resolve=loader.backupRequest
 loader.backupRequest=async path=>{if(path==='catalog/hanime')throw Error('offline');return resolve(path)}
 assert.equal((await loader.search(req))[0].id,'ocean:demo-1')
 loader.backupRequest=async()=>({url:'https://hanime.tv.invalid/watch',ua:'agent'})
 await assert.rejects(loader.findEpisodeServer(en[1],'Default'),/Videoquelle/)
 const match=new Provider()
 const full='Yubisaki Annainin Shirudaku Settai Okawari Sanhaime'
 let requestCount=0
 match.loadVideos=async q=>{
   requestCount++
   return q==='Yubisaki Annainin'?vids(q):[]
 }
 match.backupRequest=async()=>[]
 for (const query of ['SEX SALON',full]) {
   for (const media of [{id:9326}, {id:0}]) {
     const found=await match.search({query,media})
     assert.equal(found[0].id,'yubisaki-annainin')
     assert.equal(found[0].title,query)
   }
 }
 assert.equal(requestCount,1)
 const long={query:'Summer Voyage Across the Ocean',media:{id:99}}
 match.videos=async q=>q==='summer voyage'?vids('Summer Voyage'):[]
 assert.equal((await match.search(long))[0].id,'summer-voyage')
 match.videos=async()=>vids('Summer Voyage')
 for (const suffix of [' Special',' Season Two',' OVA',' Movie',' Part Two',' Vol II']) {
   assert.deepEqual(await match.search({...long,query:'Summer Voyage'+suffix}),[])
 }
 match.videos=async()=>vids('Summer Voyage','Summer Voyage Across')
 assert.deepEqual(await match.search(long),[])
 match.videos=async()=>[]
 match.backupRequest=async path=>path==='catalog/hanime'?
   [{title:'Summer Voyage',episodes:[{slug:'summer-voyage-1',number:1}]}]:[]
 match.catalogs.clear()
 assert.equal((await match.search(long))[0].id,'hanime:summer-voyage-1')
 for(const suffix of [' II',' 3',' Season Two',' Special',' OVA',' Part Two',' Movie']){
   assert.deepEqual(await match.search({...long,query:long.query+suffix}),[])
 }
 assert.deepEqual(await match.search({...long,query:'Summer Voyagers Across the Ocean'}),[])
 const retry=new Provider()
 let tries=0
 retry.loadVideos=async()=>{if(++tries===1)throw Error('temporary');return vids('Again')}
 await assert.rejects(retry.videos('Again'))
 assert.equal((await retry.videos('Again'))[0].title,'Again')
 const haven=new Provider()
 haven.videos=async()=>[]
 const second=[{title:'Demo Show',episodes:[1,2,3].map(number=>({number,slug:'demo-show-episode-'+number}))}]
 haven.backupRequest=async path=>path==='catalog/haven'?second:resolve(path)
 assert.equal((await haven.search(req))[0].id,'haven:demo-show-episode-1')
 assert.equal((await haven.search({query:'haven: Demo Show'}))[0].title,'Demo Show [HentaiHaven]')
 assert.equal((await haven.search({query:'hanime: Demo Show'}))[0].id,'hanime:demo-show-1')
 assert.deepEqual(await haven.findEpisodes('haven:../../other'),[])
 const he=await haven.findEpisodes('haven:demo-show-episode-1')
 assert.deepEqual(he.map(e=>e.number),[1,2,3])
 assert.equal(he[0].url,'https://hentaihaven.co/watch/demo-show-episode-1/')
 haven.page=async()=>({text:async()=>'"numberOfEpisodes":3'})
 haven.videos=async()=>[1,3].map(ep=>({ep,titleSlug:'demo-show',slug:'demo-show-episode-'+ep}))
 assert.deepEqual((await haven.findEpisodes('demo-show')).map(e=>e.id),
  ['demo-show-episode-1','haven:demo-show-episode-2','demo-show-episode-3'])
 const originalFetch=globalThis.fetch
 try {
   let resolutions=0
   let broken=false
   haven.page=async(path,base)=>{
     if (base) {
       assert.equal(base,'https://hentaihaven.co')
       assert.equal(path,'/watch/demo-show-episode-1/')
     }
     return {text:async()=>'<iframe src="https://nhplayer.com/v/Demo_123/"></iframe>'}
   }
   globalThis.fetch=async url=>{
     if(url==='https://cdn.1hanime.com/demo.mp4') return {status:206}
     resolutions++
     return broken?{ok:false,status:504}:{ok:true,json:async()=>({url:'https://cdn.1hanime.com/demo.mp4',ua:'agent'})}
   }
   assert.equal((await haven.findEpisodeServer(he[0],'Default')).server,'HentaiHaven')
   broken=true
   const fallback=await haven.findEpisodeServer({id:'demo-show-episode-1',number:1},'Default')
   assert.equal(fallback.server,'Hanime')
   assert.equal(resolutions,2) // one success, one failure, no retry of the identical embed
   haven.page=async()=>({text:async()=>'<iframe src="https://nhplayer.com.invalid/v/Demo_123/"></iframe>'})
   await assert.rejects(haven.backupServer('haven','demo-show-episode-1'),/Player/)
 } finally {globalThis.fetch=originalFetch}
 const damaged=new Provider()
 const used=[]
 damaged.backupServer=async(site,slug)=>{used.push([site,slug]);return {server:'Hanime'}}
 await damaged.findEpisodeServer({id:'consenting-adultery-episode-1',number:1},'Default')
 await damaged.findEpisodeServer({id:'yubisaki-kara-honki-no-netsujou-2-koibito-wa-shouboushi-season-2',number:1},'Default')
 assert.deepEqual(used,[
  ['hanime','consenting-adultery-1'],
  ['hanime','yubisaki-kara-honki-no-netsujou-koibito-wa-shouboushi-season-2']
 ])
 damaged.page=async()=>{throw Error('primary attempted')}
 damaged.alternateEpisode=async()=>undefined
 await assert.rejects(damaged.findEpisodeServer({id:'consenting-adultery-episode-2',number:2},'Default'),/primary attempted/)
 assert.equal(used.length,2)
 damaged.backupServer=async()=>{throw Error('offline')}
 await assert.rejects(damaged.findEpisodeServer({id:'consenting-adultery-episode-1',number:1},'Default'),/primary attempted/)
 console.log('Offline provider tests passed')
}
main()

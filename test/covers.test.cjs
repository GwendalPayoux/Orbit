const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');const {CoverService}=require('../desktop/covers.cjs');
const jpeg=Buffer.from([255,216,255,224,1,2,3]);
async function service(t,fetcher){const root=await fs.mkdtemp(path.join(os.tmpdir(),'orbit-cover-'));t.after(async()=>{assert.equal(path.dirname(root),path.resolve(os.tmpdir()));await fs.rm(root,{recursive:true,force:true});});return new CoverService(root,{fetcher});}
test('covers use a known Steam id, validate bytes and cache without repeat network requests',async t=>{
  let requests=0;const covers=await service(t,async()=>{requests++;return new Response(jpeg);});const game={id:'a',name:'Game',steamAppId:'123'};
  const result=await covers.get(game);assert.match(result.data,/^data:image\/jpeg;base64,/);assert.equal(result.source,'Steam');await covers.get(game);assert.equal(requests,1);
});
test('only an exact title match is accepted; unknown title has a negative cache',async t=>{
  let calls=0;const covers=await service(t,async()=>{calls++;return new Response(JSON.stringify({items:[{id:1,name:'Different Game'}]}));});assert.equal(await covers.get({id:'b',name:'Wanted Game'}),null);assert.equal(await covers.get({id:'b',name:'Wanted Game'}),null);assert.equal(calls,2);
});
test('offline preference prevents a title search and HTML is not accepted as an image',async t=>{
  let calls=0;const covers=await service(t,async()=>{calls++;return new Response('<html>not an image</html>');});assert.equal(await covers.get({id:'offline',name:'Game'},false),null);assert.equal(calls,0);assert.equal(await covers.get({id:'invalid',name:'Game',steamAppId:'123'}),null);assert.equal(calls,5);
});

test('reference fallback accepts the exact game page and caches its image',async t=>{
  const covers=await service(t,async url=>String(url).includes('storesearch')?new Response(JSON.stringify({items:[]})):String(url).includes('w/api.php')?new Response(JSON.stringify({query:{pages:{1:{title:'Wanted Game (video game)',thumbnail:{source:'https://upload.wikimedia.org/wikipedia/en/a/ab/Cover.jpg'},fullurl:'https://en.wikipedia.org/wiki/Wanted_Game'}}}})):new Response(jpeg));
  const result=await covers.get({id:'wiki',name:'Wanted Game'});assert.match(result.source,/Wikipedia/);assert.match(result.data,/^data:image/);
});

test('Steam store artwork recovers games whose legacy CDN paths are unavailable',async t=>{
const covers=await service(t,async url=>String(url).includes('appdetails')?new Response(JSON.stringify({'123':{data:{header_image:'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/123/hashed/header.jpg'}}})):String(url).includes('/hashed/')?new Response(jpeg):new Response('',{status:404}));const result=await covers.get({id:'modern',name:'Modern Game',steamAppId:'123'});assert.equal(result.source,'Steam');assert.match(result.data,/^data:image/);
});

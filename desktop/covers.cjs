const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {titleKey}=require('./games.cjs');
function imageType(bytes){if(bytes[0]===0xff&&bytes[1]===0xd8)return 'image/jpeg';if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'image/webp';return null;}
async function responseBytes(response,limit){const chunks=[];let total=0;for await(const chunk of response.body){total+=chunk.length;if(total>limit)throw Error('Image trop volumineuse');chunks.push(Buffer.from(chunk));}return Buffer.concat(chunks);}
class CoverService{
  constructor(folder,{fetcher=fetch}={}){this.folder=folder;this.fetch=fetcher;this.pending=new Map();this.tail=Promise.resolve();this.index=null;}
  async load(){if(!this.index){await fs.mkdir(this.folder,{recursive:true});this.index=JSON.parse(await fs.readFile(path.join(this.folder,'index.json'),'utf8').catch(()=>'{}'));}return this.index;}
  async persist(){await fs.writeFile(path.join(this.folder,'index.json.tmp'),JSON.stringify(this.index));await fs.rename(path.join(this.folder,'index.json.tmp'),path.join(this.folder,'index.json'));}
  async read(file){const bytes=await fs.readFile(file);if(bytes.length>5*1024*1024)return null;const mime=imageType(bytes);return mime?'data:'+mime+';base64,'+bytes.toString('base64'):null;}
  async get(game,online=true,refresh=false){
    const key=createHash('sha256').update(game.id).digest('hex');
    if(this.pending.has(key))return this.pending.get(key);
    const job=this.tail.catch(()=>{}).then(()=>this.resolve(game,key,online,refresh));this.tail=job;this.pending.set(key,job);
    try{return await job;}finally{this.pending.delete(key);}
  }
  async resolve(game,key,online,refresh){
    if(typeof online==='function')online=online();
    const index=await this.load();
    if(!refresh&&index[key]?.file){const data=await this.read(path.join(this.folder,index[key].file)).catch(()=>null);if(data)return {data,source:index[key].source,storeAppId:index[key].storeAppId};}
    if(!refresh)for(const file of game.coverLocal||[]){const data=await this.read(file).catch(()=>null);if(data)return {data,source:'Installation locale'};}
    if(!online)return null;
    if(!refresh&&index[key]?.missing&&index[key].version===2&&Date.now()-index[key].checked<86400000)return null;
    let appId=game.steamAppId;
    try{
      await new Promise(resolve=>setTimeout(resolve,300));
      if(!appId){
        const url='https://store.steampowered.com/api/storesearch/?'+new URLSearchParams({term:game.name,l:'french',cc:'FR'});
        const response=await this.fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});if(!response.ok)throw Error('Recherche indisponible');
        const bytes=await responseBytes(response,1024*1024);const items=JSON.parse(bytes.toString('utf8')).items||[];
        const match=items.find(item=>titleKey(item.name)===titleKey(game.name));appId=match?.id;
      }
      if(!/^\d+$/.test(String(appId||'')))return this.reference(game,key);
      const urls=[`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`];
      for(const url of urls){
        const response=await this.fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'});if(!response.ok)continue;
        const bytes=await responseBytes(response,5*1024*1024);const mime=imageType(bytes);if(!mime)continue;
        const file=key+'.image';await fs.writeFile(path.join(this.folder,file),bytes);
        index[key]={file,source:'Steam',storeAppId:String(appId),url,checked:Date.now()};await this.persist();
        return {data:'data:'+mime+';base64,'+bytes.toString('base64'),source:'Steam',storeAppId:String(appId)};
      }
      return this.steamReference(game,key,appId);
    }catch{return this.reference(game,key);}
  }
  async steamReference(game,key,appId){
    try{const response=await this.fetch('https://store.steampowered.com/api/appdetails/?appids='+encodeURIComponent(appId),{signal:AbortSignal.timeout(10000),redirect:'error'});
      if(response.ok){const json=JSON.parse((await responseBytes(response,2*1024*1024)).toString());const header=json[String(appId)]?.data?.header_image;
        if(header){const url=new URL(header);if(url.protocol==='https:'&&url.hostname.endsWith('.steamstatic.com')){const image=await this.fetch(url.href,{signal:AbortSignal.timeout(12000),redirect:'error'});if(image.ok){const bytes=await responseBytes(image,5*1024*1024),mime=imageType(bytes);if(mime){const file=key+'.image';await fs.writeFile(path.join(this.folder,file),bytes);this.index[key]={file,source:'Steam',storeAppId:String(appId),url:url.href,checked:Date.now()};await this.persist();return {data:'data:'+mime+';base64,'+bytes.toString('base64'),source:'Steam',storeAppId:String(appId)};}}}}
      }
    }catch{}
    return this.reference(game,key);
  }
  async reference(game,key){
    // Search encyclopaedic reference pages, accepting only the game's exact title.
    try{
      const params=new URLSearchParams({action:'query',format:'json',generator:'search',gsrsearch:game.name+' video game',gsrnamespace:'0',gsrlimit:'5',prop:'pageimages|info',inprop:'url',piprop:'thumbnail',pithumbsize:'700',pilicense:'any'});
      const response=await this.fetch('https://en.wikipedia.org/w/api.php?'+params,{signal:AbortSignal.timeout(10000),redirect:'error'});
      if(response.ok){const json=JSON.parse((await responseBytes(response,1024*1024)).toString());
        const clean=name=>titleKey(name).replace(/ (?:video game|\d{4} video game)$/,'').replaceAll(' ','');
        const page=Object.values(json.query?.pages||{}).find(p=>clean(p.title)===clean(game.name)&&p.thumbnail?.source);
        if(page){const url=new URL(page.thumbnail.source);if(url.protocol==='https:'&&url.hostname==='upload.wikimedia.org'){
          const image=await this.fetch(url.href,{signal:AbortSignal.timeout(12000),redirect:'error'});
          if(image.ok){const bytes=await responseBytes(image,5*1024*1024),mime=imageType(bytes);if(mime){const file=key+'.image';await fs.writeFile(path.join(this.folder,file),bytes);this.index[key]={file,source:'Wikipedia · '+page.title,url:page.fullurl,checked:Date.now()};await this.persist();return {data:'data:'+mime+';base64,'+bytes.toString('base64'),source:this.index[key].source};}}
        }}
      }
    }catch{}
    this.index[key]={missing:true,version:2,checked:Date.now()};await this.persist();return null;
  }
  async custom(game,file){const job=this.tail.catch(()=>{}).then(()=>this.writeCustom(game,file));this.tail=job;return job;}
  async writeCustom(game,file){
    const data=await this.read(file);if(!data)throw Error('Choisissez une image PNG, JPEG ou WebP de moins de 5 Mo');
    const index=await this.load(),key=createHash('sha256').update(game.id).digest('hex'),name=key+'.image';await fs.copyFile(file,path.join(this.folder,name));index[key]={file:name,source:'Image personnelle',checked:Date.now()};await this.persist();return {data,source:'Image personnelle'};
  }
}
module.exports={CoverService,imageType,responseBytes};

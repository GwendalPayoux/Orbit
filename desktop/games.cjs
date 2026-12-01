const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {volumeRoots}=require('./volumes.cjs');
const run=promisify(execFile);
const exists=async file=>Boolean(file)&&await fs.access(file).then(()=>true,()=>false);
const entries=async folder=>fs.readdir(folder,{withFileTypes:true}).catch(()=>[]);
const titleKey=name=>String(name||'').normalize('NFKC').toLowerCase().replace(/[™®©]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function safeJoin(root,relative){if(!root||!relative)return null;const full=path.resolve(root,relative.replace(/\\/g,path.sep));return full.startsWith(path.resolve(root)+path.sep)?full:null;}
function parseVdf(text){
  const tokens=String(text).replace(/^\uFEFF/,'').match(/"(?:\\.|[^"\\])*"|[{}]|\/\/[^\n]*|[^\s{}"]+/g)||[];let i=0;
  const value=token=>token.startsWith('"')?token.slice(1,-1).replace(/\\([\\"])/g,'$1'):token;
  function object(){const result=Object.create(null);while(i<tokens.length){let token=tokens[i++];if(token.startsWith('//'))continue;if(token==='}')break;if(token==='{')throw Error('Manifeste VDF invalide');const key=value(token);let next=tokens[i++];while(next?.startsWith('//'))next=tokens[i++];if(next===undefined)throw Error('Valeur VDF manquante');result[key]=next==='{'?object():value(next);}return result;}
  return object();
}
function xmlAttributes(text,tag){
  const clean=String(text).replace(/<!--[\s\S]*?-->/g,'');const found=[];
  const decode=s=>s.replace(/&(?:amp|quot|apos|lt|gt);/g,x=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'}[x]));
  for(const match of clean.matchAll(new RegExp('<'+tag+'\\b([^>]*)>','gi'))){const attrs={};for(const a of match[1].matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))attrs[a[1]]=decode(a[2]??a[3]);found.push(attrs);}return found;
}
function game(name,installation){return {name:name.trim(),type:'game',source:'gaming',hidden:false,installations:[installation],target:installation.executable||installation.installDir||'',executable:installation.executable||'',launcher:installation.launcher,storeId:installation.storeId,installDir:installation.installDir};}
const technical=/\b(redistributables?|dedicated server|steamworks|sdk|proton|steam linux runtime|crash|helper|uninstall|launcher|server tools)\b|^(?:blender|wallpaper engine|obs studio|aseprite|steamvr|godot engine|3dmark|vrmark)$/i;
async function findExecutables(root,name,depth=3){
  if(!root)return [];const files=[];const queue=[[root,0]];let visited=0;
  while(queue.length&&visited++<180){const [folder,level]=queue.shift();for(const e of await entries(folder)){
    if(e.isSymbolicLink())continue;const full=path.join(folder,e.name);
    if(e.isDirectory()&&level<depth&&!/^(?:redist|__installer|support|cache|\.egstore|node_modules|\.git)$/i.test(e.name))queue.push([full,level+1]);
    else if(e.isFile()&&/\.exe$/i.test(e.name)&&!/crash|helper|unins|setup|install|service|reporter|cef|redist|updat|launcher|anticheat|eac|server|benchmark|config|editor|diagnostic/i.test(e.name))files.push(full);
  }}
  const key=titleKey(name).replaceAll(' ','');
  files.sort((a,b)=>{const score=f=>{const base=titleKey(path.basename(f,'.exe')).replaceAll(' ','');return (base===key?100:base.includes(key)||key.includes(base)?35:0)+(/shipping/i.test(f)?15:0)-f.split(path.sep).length;};return score(b)-score(a);});return files.slice(0,12);
}
async function findExecutable(root,name,depth=3){return (await findExecutables(root,name,depth))[0]||'';}
const ci=(object,key)=>object?.[Object.keys(object||{}).find(k=>k.toLowerCase()===key.toLowerCase())];
async function steamHistory(roots){
  const history=new Map();for(const root of roots)for(const e of await entries(path.join(root,'userdata'))){if(!e.isDirectory()||!/^\d+$/.test(e.name))continue;
    try{const parsed=parseVdf(await fs.readFile(path.join(root,'userdata',e.name,'config/localconfig.vdf'),'utf8'));const store=ci(parsed,'UserLocalConfigStore')||parsed;const apps=ci(ci(ci(ci(store,'Software'),'Valve'),'Steam'),'apps')||{};
      for(const [id,value] of Object.entries(apps)){if(!/^\d+$/.test(id)||typeof value!=='object')continue;const last=Number(ci(value,'LastPlayed'))*1000,minutes=Number(ci(value,'Playtime'));const record={lastUsed:Number.isFinite(last)&&last>0&&last<Date.now()+86400000?last:0,seconds:Number.isFinite(minutes)&&minutes>0&&minutes<20*365*24*60?minutes*60:0};const prior=history.get(id);history.set(id,{lastUsed:Math.max(prior?.lastUsed||0,record.lastUsed),seconds:Math.max(prior?.seconds||0,record.seconds)});}
    }catch{}
  }return history;
}
async function steamGames(roots,{signal}={}){
  const libraries=new Set(roots.filter(Boolean).map(root=>path.basename(root).toLowerCase()==='steamapps'?path.dirname(root):root));
  for(const root of [...libraries]){try{const data=parseVdf(await fs.readFile(path.join(root,'steamapps/libraryfolders.vdf'),'utf8')).libraryfolders||{};for(const value of Object.values(data))if(typeof value==='object'&&value.path)libraries.add(value.path);else if(typeof value==='string'&&path.isAbsolute(value))libraries.add(value);}catch{}}
  const history=await steamHistory([...libraries]);
  const games=[];
  for(const root of libraries){for(const e of await entries(path.join(root,'steamapps'))){if(signal?.aborted)throw Error('Analyse annulée');if(!/^appmanifest_\d+\.acf$/i.test(e.name))continue;
    try{const a=parseVdf(await fs.readFile(path.join(root,'steamapps',e.name),'utf8')).AppState;if(!a||!/^\d+$/.test(a.appid)||!a.name?.trim()||technical.test(a.name))continue;
      const installDir=safeJoin(path.join(root,'steamapps/common'),a.installdir);if(!installDir||!await exists(installDir)||(a.StateFlags!==undefined&&!(Number(a.StateFlags)&4)))continue;
      const executable=await findExecutable(installDir,a.name);const g=game(a.name,{launcher:'Steam',storeId:a.appid,installDir,executable,launch:{kind:'uri',uri:`steam://rungameid/${a.appid}`}});
      Object.assign(g,history.get(a.appid)||{});g.steamAppId=a.appid;g.coverLocal=[path.join(root,`appcache/librarycache/${a.appid}_library_600x900.jpg`),path.join(root,`appcache/librarycache/${a.appid}/library_600x900.jpg`)];games.push(g);
    }catch(error){if(signal?.aborted)throw error;}
  }}return games;
}
async function epicGames(manifestRoots,{signal}={}){
  const games=[];
  for(const root of manifestRoots)for(const e of await entries(root)){if(signal?.aborted)throw Error('Analyse annulée');if(!e.isFile()||!e.name.endsWith('.item'))continue;
    try{const a=JSON.parse(await fs.readFile(path.join(root,e.name),'utf8'));if(!a.DisplayName?.trim()||!a.AppName||a.bIsIncompleteInstall||a.bIsApplication===false||a.AppCategories?.some(c=>['dlc','plugins','engines','software'].includes(c))||/^unreal\s*(engine|editor)/i.test(a.DisplayName)||!await exists(a.InstallLocation))continue;
      const executable=safeJoin(a.InstallLocation,a.LaunchExecutable||'');if(!executable||!await exists(executable))continue;
      const key=[a.CatalogNamespace,a.CatalogItemId,a.AppName].filter(Boolean).map(encodeURIComponent).join(':');
      games.push(game(a.DisplayName,{launcher:'Epic Games',storeId:a.AppName,installDir:a.InstallLocation,executable,launch:{kind:'uri',uri:`com.epicgames.launcher://apps/${key}?action=launch&silent=true`}}));
    }catch(error){if(signal?.aborted)throw error;}
  }return games;
}
async function xboxGame(config,packageFamily='',fallbackName=''){
  const text=await fs.readFile(config,'utf8');const visual=xmlAttributes(text,'ShellVisuals')[0]||{},identity=xmlAttributes(text,'Identity')[0]||{};
  const exe=xmlAttributes(text,'Executable').find(a=>a.Name&&!/^true$/i.test(a.IsDevOnly||''));
  const name=visual.DefaultDisplayName?.startsWith('ms-resource:')?fallbackName:visual.DefaultDisplayName||fallbackName;
  if(!exe||!name?.trim()||technical.test(name))return null;
  const installDir=path.dirname(config),executable=safeJoin(installDir,exe.Name);if(!executable||!await exists(executable))return null;
  const launch=packageFamily?{kind:'aumid',aumid:packageFamily+'!'+(exe.Id||'Game')}:{kind:'file',file:await exists(path.join(installDir,'gamelaunchhelper.exe'))?path.join(installDir,'gamelaunchhelper.exe'):executable};
  const g=game(name,{launcher:'Xbox',storeId:identity.Name||installDir,installDir,executable,launch});
  const logo=safeJoin(installDir,visual.Square480x480Logo||visual.Square150x150Logo||visual.StoreLogo||'');if(logo)g.coverLocal=[logo];return g;
}
async function windowsCatalog({signal}={}){
  const script=`$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new();
    $keys=@('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*');
    $apps=@(Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and ($_.Publisher -match 'Electronic Arts|Ubisoft|Blizzard|GOG' -or $_.PSChildName -match '^Steam App ') } | Select-Object DisplayName,Publisher,InstallLocation,DisplayIcon,PSChildName);
    $steam=(Get-ItemProperty 'HKCU:\\Software\\Valve\\Steam' -ErrorAction SilentlyContinue).SteamPath;
    if (-not $steam) { $steam=(Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam' -ErrorAction SilentlyContinue).InstallPath };
    $uplay=@(Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs\\*','HKLM:\\SOFTWARE\\Ubisoft\\Launcher\\Installs\\*' -ErrorAction SilentlyContinue | Select-Object InstallDir,PSChildName);
    $starts=@(Get-StartApps -ErrorAction SilentlyContinue);
    $packages=@(Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and (Test-Path -LiteralPath (Join-Path $_.InstallLocation 'MicrosoftGame.config')) } | Select-Object InstallLocation,PackageFamilyName,@{n='DisplayName';e={ $family=$_.PackageFamilyName; ($starts | Where-Object { $_.AppID -like ($family + '!*') } | Select-Object -First 1).Name }});
    @{apps=$apps;steam=$steam;uplay=$uplay;packages=$packages} | ConvertTo-Json -Compress -Depth 5`;
  const {stdout}=await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,signal,timeout:45000,maxBuffer:8*1024*1024});return JSON.parse(stdout.trim()||'{}');
}
async function registryGames(records,uplay=[]){
  const games=[];
  for(const a of records||[]){
    const name=a.DisplayName?.trim(),publisher=a.Publisher||'';if(!name||technical.test(name)||/^(?:Origin|EA app|Battle\.net|Ubisoft Connect|Uplay|GOG Galaxy)$/i.test(name)||/^Steam App /.test(a.PSChildName||''))continue;
    const launcher=/Electronic Arts/i.test(publisher)?'EA / Origin':/Ubisoft/i.test(publisher)?'Ubisoft Connect':/Blizzard/i.test(publisher)?'Battle.net':/GOG/i.test(publisher)?'GOG':null;
    if(!launcher||!a.InstallLocation||!await exists(a.InstallLocation))continue;
    let executable=String(a.DisplayIcon||'').replace(/^"([^"]+)".*$/,'$1').replace(/,\s*-?\d+$/,'');
    if(!/\.exe$/i.test(executable)||/launcher|unins|helper|icon/i.test(path.basename(executable))||!await exists(executable))executable=await findExecutable(a.InstallLocation,name);
    const ubisoft=uplay.find(x=>path.resolve(x.InstallDir||'.').toLowerCase()===path.resolve(a.InstallLocation).toLowerCase());
    if(!executable&&!ubisoft)continue;
    const launch=ubisoft&&/^\d+$/.test(ubisoft.PSChildName)?{kind:'uri',uri:`uplay://launch/${ubisoft.PSChildName}/0`}:{kind:'file',file:executable};
    games.push(game(name,{launcher,storeId:a.PSChildName||a.InstallLocation,installDir:a.InstallLocation,executable,launch}));
  }
  for(const entry of uplay){if(!entry.InstallDir||!/^\d+$/.test(entry.PSChildName||'')||games.some(g=>g.installDir.toLowerCase()===entry.InstallDir.toLowerCase())||!await exists(entry.InstallDir))continue;const name=path.basename(entry.InstallDir.replace(/[\\/]$/,''));if(!name||technical.test(name))continue;const executable=await findExecutable(entry.InstallDir,name);games.push(game(name,{launcher:'Ubisoft Connect',storeId:entry.PSChildName,installDir:entry.InstallDir,executable,launch:{kind:'uri',uri:`uplay://launch/${entry.PSChildName}/0`}}));}
  return games;
}
async function discoverGames({extraRoots=[],signal,onProgress=()=>{},platform=process.platform,roots:specifiedRoots,catalog:specifiedCatalog}={}){
  const warnings=[],all=[];const roots=specifiedRoots||await volumeRoots().catch(()=>[]);
  let catalog=specifiedCatalog||{};
  if(platform==='win32'&&!specifiedCatalog){try{catalog=await windowsCatalog({signal});}catch(error){if(signal?.aborted)throw error;warnings.push('Certaines informations Windows sont inaccessibles.');}}
  const home=os.homedir();const steamRoots=new Set([catalog.steam,...extraRoots,...roots.flatMap(root=>['Steam','SteamLibrary','Games/Steam','Games/SteamLibrary','Program Files (x86)/Steam'].map(p=>path.join(root,p))),path.join(home,'.local/share/Steam'),path.join(home,'.steam/steam'),path.join(home,'Library/Application Support/Steam')].filter(Boolean));
  onProgress({phase:'Steam',message:'Lecture des bibliothèques Steam…'});all.push(...await steamGames([...steamRoots],{signal}));
  onProgress({phase:'Epic',message:'Lecture des installations Epic Games…'});
  const programData=process.env.ProgramData||'C:\\ProgramData';
  all.push(...await epicGames([path.join(programData,'Epic/EpicGamesLauncher/Data/Manifests'),path.join(home,'Library/Application Support/Epic/EpicGamesLauncher/Data/Manifests'),...extraRoots.map(root=>path.join(root,'EpicGamesLauncher/Data/Manifests'))],{signal}));
  onProgress({phase:'Xbox',message:'Lecture des jeux Xbox et des autres launchers…'});
  for(const a of catalog.packages||[])try{const g=await xboxGame(path.join(a.InstallLocation,'MicrosoftGame.config'),a.PackageFamilyName,a.DisplayName);if(g)all.push(g);}catch{}
  for(const root of [...roots,...extraRoots])for(const base of [path.join(root,'XboxGames'),root]){
    for(const entry of await entries(base)){if(signal?.aborted)throw Error('Analyse annulée');if(!entry.isDirectory()||entry.isSymbolicLink())continue;for(const relative of ['Content/MicrosoftGame.config','MicrosoftGame.config']){try{const g=await xboxGame(path.join(base,entry.name,relative));if(g)all.push(g);}catch{}}}
  }
  all.push(...await registryGames(catalog.apps,catalog.uplay));
  if(platform==='win32'){
    const folders=[['EA / Origin','EA Games'],['EA / Origin','Origin Games'],['EA / Origin','Program Files/EA Games'],['EA / Origin','Program Files (x86)/Origin Games'],['Ubisoft Connect','Ubisoft Games'],['Ubisoft Connect','Program Files (x86)/Ubisoft/Ubisoft Game Launcher/games']];
    for(const root of [...roots,...extraRoots]){
      for(const [launcher,relative] of folders)for(const e of await entries(path.join(root,relative))){if(signal?.aborted)throw Error('Analyse annulée');if(!e.isDirectory()||e.isSymbolicLink()||technical.test(e.name))continue;const installDir=path.join(root,relative,e.name),executable=await findExecutable(installDir,e.name);if(executable)all.push(game(e.name,{launcher,storeId:installDir,installDir,executable,launch:{kind:'file',file:executable}}));}
      for(const base of [root,path.join(root,'Games'),path.join(root,'Program Files (x86)')])for(const e of await entries(base)){if(signal?.aborted)throw Error('Analyse annulée');if(!e.isDirectory()||e.isSymbolicLink())continue;const installDir=path.join(base,e.name);if(!await exists(path.join(installDir,'.build.info')))continue;const executable=await findExecutable(installDir,e.name);if(executable)all.push(game(e.name,{launcher:'Battle.net',storeId:installDir,installDir,executable,launch:{kind:'file',file:executable}}));}
    }
  }
  // User-selected library roots can be used to locate additional Steam libraries.
  for(const root of extraRoots)for(const e of await entries(root))if(e.isDirectory()&&!e.isSymbolicLink())all.push(...await steamGames([path.join(root,e.name)],{signal}));
  const byInstall=new Map();for(const g of all){const i=g.installations[0],key=i.launcher==='Xbox'?'xbox:'+i.storeId:titleKey(g.name)+'|'+path.resolve(i.installDir).toLowerCase();if(!byInstall.has(key)||i.launch.kind==='aumid')byInstall.set(key,g);}
  if(platform==='win32')for(const g of byInstall.values()){if(signal?.aborted)throw Error('Analyse annulée');const i=g.installations[0];i.processExecutables=await findExecutables(i.installDir,g.name);}
  return {games:[...byInstall.values()],summary:{volumes:roots.length,found:byInstall.size,warnings}};
}

// Collapse cosmetic title variants only. Editions and sequels retain their identity.
function canonicalTitle(name){return titleKey(name).replace(/^gmod$/,'garrysmod').replace(/\bgarry s mod\b/g,'garrysmod').replace(/\bgarrys mod\b/g,'garrysmod').replace(/\b(win64|win32|x64|x86|64 bit|32 bit|shipping|executable)\b/g,'').replace(/\b(game of the year) edition\b/g,'$1').replace(/\s+/g,'').trim();}
function sameGame(a,b){
  const ai=a.installations||[],bi=b.installations||[];
  if(ai.some(i=>bi.some(j=>i.launcher===j.launcher&&i.storeId&&i.storeId===j.storeId)))return true;
  const physical=i=>[i.executable,i.launch?.kind==='file'?i.launch.file:null].filter(Boolean).map(f=>String(f).replace(/\\/g,'/').toLowerCase());
  if(ai.some(i=>bi.some(j=>physical(i).some(f=>physical(j).includes(f)))))return true;
  const manualInside=(manual,official)=>manual.filter(i=>i.launcher==='Manuel').some(i=>official.filter(j=>j.launcher!=='Manuel'&&j.installDir).some(j=>{const root=String(j.installDir).replace(/\\/g,'/').replace(/\/$/,'').toLowerCase();return root.length>5&&physical(i).some(f=>f.startsWith(root+'/'));}));
  if(manualInside(ai,bi)||manualInside(bi,ai))return true;
  return Boolean(canonicalTitle(a.name))&&canonicalTitle(a.name)===canonicalTitle(b.name);
}
function deduplicateGames(state){
  const official=a=>(a.installations||[]).some(i=>i.launcher!=='Manuel');
  const ordered=[...state.apps].sort((a,b)=>Number(official(b))-Number(official(a))||(b.lastUsed||0)-(a.lastUsed||0));
  const result=[];
  for(const game of ordered){const keep=result.find(a=>sameGame(a,game));if(!keep){result.push(game);continue;}
    keep.seconds=Math.max(keep.seconds||0,game.seconds||0);keep.lastUsed=Math.max(keep.lastUsed||0,game.lastUsed||0);keep.favorite=Boolean(keep.favorite||game.favorite);keep.rating??=game.rating;
    if(game.notes&&game.notes!==keep.notes)keep.notes=keep.notes?keep.notes+'\n\n'+game.notes:game.notes;
    if((!keep.progress||keep.progress==='backlog')&&game.progress)keep.progress=game.progress;
    keep.coverLocal=[...new Set([...(keep.coverLocal||[]),...(game.coverLocal||[])])];keep.steamAppId||=game.steamAppId;
    keep.installations||=[];
    for(const i of game.installations||[])if(!keep.installations.some(j=>j.launcher===i.launcher&&j.storeId===i.storeId))keep.installations.push(i);
    // Keep an official launch target first; never discard journals from removed cards.
    keep.installations.sort((a,b)=>Number(a.launcher==='Manuel')-Number(b.launcher==='Manuel'));
    keep.preferredInstallation=Math.max(0,keep.installations.findIndex(i=>i.installed!==false));
  }
  state.apps=result;return state;
}

function mergeGames(state,found,createId){
  let added=0;for(const candidate of found){if(!candidate.name?.trim())continue;const keys=candidate.installations.map(i=>i.launcher+':'+i.storeId);
    let existing=state.apps.find(a=>sameGame(a,candidate));
    if(!existing){existing={...candidate,id:createId(),seconds:candidate.seconds||0,lastUsed:candidate.lastUsed||0,favorite:false,rating:null,notes:'',progress:'backlog'};state.apps.push(existing);added++;}
    else{if(!(existing.installations||[]).some(i=>i.launcher!=='Manuel')&&candidate.installations.some(i=>i.launcher!=='Manuel'))existing.name=candidate.name;existing.installations||=[];for(const installation of candidate.installations){const index=existing.installations.findIndex(i=>i.launcher===installation.launcher&&i.storeId===installation.storeId);if(index>=0)existing.installations[index]=installation;else existing.installations.push(installation);}for(const field of ['steamAppId','coverLocal'])if(candidate[field])existing[field]=candidate[field];if(!existing.executable&&candidate.executable)existing.executable=candidate.executable;if(existing.preferredInstallation===undefined)existing.preferredInstallation=Math.max(0,existing.installations.findIndex(i=>i.launcher!=='Manuel'));}
    existing.installed=true;
    existing.seconds=Math.max(existing.seconds||0,candidate.seconds||0);existing.lastUsed=Math.max(existing.lastUsed||0,candidate.lastUsed||0);
  }deduplicateGames(state);return {added};
}
async function reconcileInstalled(state,found,{uncertain=false}={}){
  const seen=new Set(found.flatMap(a=>a.installations.map(i=>i.launcher+':'+i.storeId)));
  for(const a of state.apps){for(const i of a.installations||[]){
    if(i.launcher==='Manuel')i.installed=await exists(i.launch.file);
    else if(seen.has(i.launcher+':'+i.storeId))i.installed=true;
    else if(!uncertain||!await exists(i.installDir))i.installed=false;
  }const official=a.installations.some(i=>i.launcher!=='Manuel');a.installed=a.installations.some(i=>(!official||!i.legacy)&&i.installed!==false);
    if(a.installations[a.preferredInstallation||0]?.installed===false){const index=a.installations.findIndex(i=>i.installed!==false);if(index>=0)a.preferredInstallation=index;}
  }
}
function migrateGaming(state){
  if(state.gamingVersion)return state;
  state.legacy={apps:state.apps||[],categories:state.categories||[],routines:state.routines||[]};
  state.apps=(state.apps||[]).filter(a=>a.type==='game'&&!a.hidden).map(a=>({...a,source:'gaming',rating:a.rating??null,notes:a.notes||'',progress:a.progress||'backlog',installations:[{launcher:'Manuel',storeId:a.id,legacy:true,installDir:a.installDir||'',executable:a.trackingUnsupported||/\/(steam|eadesktop|origin|upc|ubisoftconnect|battle\.net|battle\.net launcher|epicgameslauncher)\.exe$/i.test(String(a.executable||'').replace(/\\/g,'/'))?'':a.executable||'',launch:{kind:'file',file:a.target}}]}));
  state.gamingVersion=1;state.settings={autoCovers:true,motion:true,autoScan:true,...state.settings};state.libraryFolders||=[];state.scannedOnce=false;return state;
}
function editGame(a,changes){
  const next={};
  if(Object.hasOwn(changes,'rating')){if(changes.rating!==null&&(!Number.isInteger(changes.rating)||changes.rating<1||changes.rating>5))throw Error('La note doit être comprise entre 1 et 5');next.rating=changes.rating;}
  if(Object.hasOwn(changes,'notes')){if(typeof changes.notes!=='string'||changes.notes.length>20000)throw Error('Notes trop longues (20 000 caractères maximum)');next.notes=changes.notes;}
  if(Object.hasOwn(changes,'progress')){if(!['backlog','playing','completed','paused','dropped'].includes(changes.progress))throw Error('Statut invalide');next.progress=changes.progress;}
  if(typeof changes.favorite==='boolean')next.favorite=changes.favorite;
  Object.assign(a,next);
}
function allowedLaunch(launch){if(launch?.kind==='file')return typeof launch.file==='string'&&path.isAbsolute(launch.file);if(launch?.kind==='aumid')return /^[\w.\-]+![\w.\-]+$/.test(launch.aumid);return launch?.kind==='uri'&&/^(steam:\/\/rungameid\/\d+|uplay:\/\/launch\/\d+\/0|com\.epicgames\.launcher:\/\/apps\/[\w%:.-]+\?action=launch&silent=true)$/.test(launch.uri);}
module.exports={deduplicateGames,canonicalTitle,sameGame,parseVdf,xmlAttributes,titleKey,safeJoin,steamHistory,steamGames,epicGames,xboxGame,registryGames,discoverGames,mergeGames,migrateGaming,reconcileInstalled,editGame,allowedLaunch,findExecutable,findExecutables};

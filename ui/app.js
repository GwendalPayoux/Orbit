const $=selector=>document.querySelector(selector);
const native=Boolean(window.orbit),escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const progressLabels={backlog:'À jouer',playing:'En cours',completed:'Terminé',paused:'En pause',dropped:'Abandonné'};
let state={apps:[],settings:{motion:true,autoCovers:true,autoScan:true},libraryFolders:[],running:[],pending:[],theme:'dark'},filter='all',sourceFilter='',detailId=null,scanning=false,noteTimer,featuredId=null;
const coverCache=new Map(),coverJobs=new Map();let coverObserver;
const demoGames=[['Elden Ring','1245620','Steam',9.4],['Hollow Knight','367520','Steam',24.5],['Cyberpunk 2077','1091500','GOG',12.1],['Red Dead Redemption 2','1174180','Epic Games',3.2],['Stardew Valley','413150','Steam',47],['Forza Horizon 5','1551360','Xbox',5.6]];
const demo={gamingVersion:1,theme:'dark',settings:{motion:true,autoCovers:true,autoScan:false},libraryFolders:[],running:[],pending:[],scannedOnce:true,apps:demoGames.map((a,i)=>({id:'demo-'+i,name:a[0],steamAppId:a[1],seconds:a[3]*3600,lastUsed:Date.now()-i*86400000,favorite:i===0||i===2,rating:[5,5,4,null,5,4][i],notes:'',progress:i===1?'completed':i===0?'playing':'backlog',installations:[{launcher:a[2],storeId:a[1],installDir:'Aperçu interactif',launch:{kind:'file'}}]}))};
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').hidden=true,6000);}
function normalize(s){s.apps=(s.apps||[]).filter(a=>a.name?.trim()&&a.type!=='software'&&a.installed!==false);s.running||=[];s.pending||=[];s.paused||=[];s.settings={motion:true,autoCovers:true,autoScan:true,...s.settings};s.libraryFolders||=[];return s;}
async function call(method,...args){
  try{
    if(native)return await window.orbit[method](...args);
    if(method==='library')return JSON.parse(localStorage.getItem('orbit-gaming-preview')||'null')||structuredClone(demo);
    if(['launch','scan','add','addFolder','relink','coverChoose'].includes(method)){toast('Aperçu web : cette action est disponible dans l’application de bureau.');return method==='scan'?{state,summary:{found:state.apps.length,volumes:0,warnings:[]},added:0}:state;}
    if(method==='update')Object.assign(state.apps.find(a=>a.id===args[0]),args[1]);
    if(method==='settings'){const changes={...args[0]};if(changes.theme){state.theme=changes.theme;delete changes.theme;}Object.assign(state.settings,changes);}
    if(method==='remove')state.apps=state.apps.filter(a=>a.id!==args[0]);
    localStorage.setItem('orbit-gaming-preview',JSON.stringify(state));return structuredClone(state);
  }catch(error){toast(error.message||'Cette action n’a pas pu aboutir.');return null;}
}
function accept(next){state=normalize(next);window.orbitLibraryReady=true;render();}
async function patch(id,changes){const next=await call('update',id,changes);if(next){accept(next);if(detailId===id)renderDetailStats();return true;}return false;}
function duration(seconds){if(!seconds)return 'Pas encore joué';return seconds<3600?`${Math.max(1,Math.floor(seconds/60))} min de jeu`:`${(seconds/3600).toLocaleString('fr-FR',{maximumFractionDigits:1})} h de jeu`;}
function platforms(a){return [...new Set((a.installations||[]).filter(i=>i.installed!==false).map(i=>i.launcher))];}
function lastPlayed(a){if(!a.lastUsed)return 'À découvrir';const days=Math.floor((Date.now()-a.lastUsed)/86400000);return days===0?'Joué aujourd’hui':days===1?'Joué hier':`Il y a ${days} jours`;}
function filtered(){
  const query=$('#search').value.toLocaleLowerCase('fr');
  const games=state.apps.filter(a=>(!sourceFilter||platforms(a).includes(sourceFilter))&&(filter!=='favorites'||a.favorite)&&(filter!=='completed'||a.progress==='completed')&&(filter!=='recent'||a.lastUsed)&&a.name.toLocaleLowerCase('fr').includes(query));
  const mode=filter==='recent'?'recent':$('#sort').value;
  return games.sort((a,b)=>mode==='az'?a.name.localeCompare(b.name,'fr'):mode==='za'?b.name.localeCompare(a.name,'fr'):mode==='rating'?(b.rating||0)-(a.rating||0)||a.name.localeCompare(b.name,'fr'):mode==='time'?(b.seconds||0)-(a.seconds||0):(b.lastUsed||0)-(a.lastUsed||0)||a.name.localeCompare(b.name,'fr'));
}
function applyTheme(){document.body.classList.toggle('light',state.theme==='light'||state.theme==='system'&&matchMedia('(prefers-color-scheme: light)').matches);document.body.classList.toggle('reduce-motion',!state.settings.motion);$('#theme').value=state.theme||'dark';window.renderWindowPreferences?.();$('#motion').checked=state.settings.motion;$('#auto-covers').checked=state.settings.autoCovers;$('#auto-scan').checked=state.settings.autoScan;}
function render(){
  applyTheme();$('#total').textContent=state.apps.length;const sources=[...new Set(state.apps.flatMap(platforms))].sort();$('#source-total').textContent=sources.length;
  $('#sources').innerHTML=sources.map(source=>`<button class="source-button ${sourceFilter===source?'active':''}" data-source="${escape(source)}"><span class="store-icon" aria-hidden="true">${escape(source==='Epic Games'?'EP':source==='Battle.net'?'B':source.slice(0,1))}</span><span>${escape(source)}</span><span class="source-count">${state.apps.filter(a=>platforms(a).includes(source)).length}</span></button>`).join('');
  document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter&&!sourceFilter));
  const label=sourceFilter||({all:'Tous les jeux',recent:'Récemment joués',favorites:'Favoris',completed:'Terminés'})[filter];$('#view-title').textContent=filter==='all'&&!sourceFilter?'Votre collection':label;
  const games=filtered();$('#count').textContent=games.length;$('#collection-description').textContent=sourceFilter?`Votre bibliothèque ${sourceFilter}.`:'Des mondes à explorer, à votre rythme.';
  coverObserver?.disconnect();
  $('#games').innerHTML=games.map(a=>`<article class="game-card card" data-card="${escape(a.id)}"><div class="card-media"><button class="game-open" data-open="${escape(a.id)}" aria-label="Ouvrir la fiche de ${escape(a.name)}"><span class="cover-placeholder" aria-hidden="true">${escape(a.name.slice(0,2).toUpperCase())}</span><img class="game-cover" data-cover="${escape(a.id)}" alt="" loading="lazy"></button><button class="favorite" data-favorite="${escape(a.id)}" aria-label="${a.favorite?'Retirer des':'Ajouter aux'} favoris" aria-pressed="${Boolean(a.favorite)}">${a.favorite?'★':'☆'}</button><span class="source-tag">${escape(platforms(a)[0]||'Manuel')}</span><button class="play-overlay" data-play="${escape(a.id)}" aria-label="Jouer à ${escape(a.name)}">▷</button></div><button class="game-title" data-open="${escape(a.id)}">${escape(a.name)}</button><div class="card-meta"><span data-usage="${escape(a.id)}">${lastPlayed(a)}</span><span class="card-stars" aria-label="${a.rating?a.rating+' sur 5':'Pas encore noté'}">${a.rating?'★'.repeat(a.rating):''}</span></div></article>`).join('');
  coverObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){loadCover(entry.target.dataset.cover);coverObserver.unobserve(entry.target);}},{rootMargin:'150px'});document.querySelectorAll('[data-cover]').forEach(img=>coverObserver.observe(img));
  $('#empty').hidden=games.length>0;$('#empty-message').textContent=state.apps.length?'Aucun jeu ne correspond à ces filtres. Modifiez la recherche ou la plateforme.':'Synchronisez vos bibliothèques pour retrouver les jeux installés sur vos disques.';$('#empty-scan').hidden=state.apps.length>0;
  $('#library-summary').textContent=native?`${state.apps.length} jeu${state.apps.length!==1?'x':''} · ${sources.length} plateforme${sources.length!==1?'s':''} · Bibliothèque locale`:'Aperçu interactif · Jeux d’exemple';
  $('#collection-filter').value=filter;renderFeatured();window.renderDashboard?.();renderUsage();if(!$('#dashboard').hidden)document.querySelectorAll('[data-filter]').forEach(b=>b.classList.remove('active'));else document.querySelector('#navigation [data-filter=all]').classList.add('active');
}
function renderFeatured(){
  const a=filtered().sort((a,b)=>(b.lastUsed||0)-(a.lastUsed||0))[0];$('#featured').hidden=!a;if(!a)return;
  if(featuredId!==a.id){featuredId=a.id;$('#featured-art').classList.remove('loaded');$('#featured-art').removeAttribute('src');}
  $('#featured-name').textContent=a.name;$('#featured-name').title=a.name;$('#featured-source').textContent=platforms(a).join(' · ');$('#featured-meta').textContent=`${duration(a.seconds)}  ·  ${progressLabels[a.progress||'backlog']}`;
  $('#featured-play').dataset.play=a.id;$('#featured-info').dataset.open=a.id;loadCover(a.id);
}
function renderUsage(){
  for(const a of state.apps){const running=state.running.includes(a.id),pending=state.pending.includes(a.id);const el=document.querySelector(`[data-usage="${CSS.escape(a.id)}"]`);if(el){el.textContent=running?'En cours de jeu':lastPlayed(a);if(running){const dot=document.createElement('i');dot.className='running-dot';el.prepend(dot);}}
    document.querySelectorAll(`[data-play="${CSS.escape(a.id)}"]`).forEach(b=>{b.disabled=running||pending;if(b.id==='featured-play'||b.id==='detail-play')b.textContent=running?'En cours de jeu':pending?'Démarrage…':'▷ Jouer';});
  }
  if(detailId)renderDetailStats();
}
async function loadCover(id,refresh=false){
  if(!refresh&&coverCache.has(id)){applyCover(id,coverCache.get(id));return;}
  if(coverJobs.has(id))return coverJobs.get(id);
  const game=state.apps.find(a=>a.id===id);if(!game)return;
  const task=(async()=>{
    let cover=null;
    if(native)cover=await call(refresh?'coverRefresh':'cover',id);
    else if(game.steamAppId&&state.settings.autoCovers)cover={data:`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${game.steamAppId}/library_600x900.jpg`,source:'Steam'};
    coverCache.set(id,cover);applyCover(id,cover);
  })();coverJobs.set(id,task);try{await task;}finally{coverJobs.delete(id);}
}
function applyCover(id,cover){
  if(!cover?.data)return;
  const image=document.querySelector(`[data-cover="${CSS.escape(id)}"]`);if(image&&image.src!==cover.data){image.onload=()=>image.classList.add('loaded');image.onerror=()=>{image.classList.remove('loaded');image.removeAttribute('src');};image.src=cover.data;}
  if(featuredId===id){const art=$('#featured-art');if(art.src!==cover.data){art.onload=()=>art.classList.add('loaded');art.onerror=()=>art.classList.remove('loaded');art.src=cover.data;}}
  if(detailId===id){const art=$('#detail-cover');art.hidden=false;art.onerror=()=>art.hidden=true;art.src=cover.data;$('#cover-credit').textContent=`Visuel : ${cover.source||'bibliothèque locale'}`;}
}
function openGame(id){
  const a=state.apps.find(a=>a.id===id);if(!a)return;detailId=id;$('#detail-name').textContent=a.name;$('#detail-source').textContent=platforms(a).join(' / ');$('#game-notes').value=a.notes||'';$('#save-state').textContent='';$('#detail-placeholder').textContent=a.name.slice(0,2).toUpperCase();$('#detail-cover').hidden=true;$('#detail-cover').removeAttribute('src');$('#cover-credit').textContent='';
  $('#preferred-installation').innerHTML=(a.installations||[]).map((i,n)=>i.installed===false?'':`<option value="${n}">${escape(i.launcher)}</option>`).join('');$('#preferred-installation').value=a.preferredInstallation||0;$('#installation-choice').hidden=(a.installations?.filter(i=>i.installed!==false).length||0)<2;
  $('#detail-play').dataset.play=id;$('#detail-favorite').dataset.fav=id;$('#install-location').textContent=a.installations?.[a.preferredInstallation||0]?.installDir||'Emplacement personnalisé';
  renderDetailStats();applyCover(id,coverCache.get(id));loadCover(id);$('#game-dialog').showModal();
}
function renderDetailStats(){
  const a=state.apps.find(a=>a.id===detailId);if(!a)return;$('#detail-time').textContent=`${duration(a.seconds)} · ${lastPlayed(a)}`;$('#game-progress').value=a.progress||'backlog';$('#detail-favorite').textContent=a.favorite?'★ Favori':'☆ Favori';
  $('#install-location').textContent=a.installations?.[a.preferredInstallation||0]?.installDir||'Emplacement personnalisé';
  if($('#rating').dataset.value!==String(a.rating||0)){$('#rating').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" class="${a.rating>=n?'selected':''}" data-rate="${n}" aria-label="${n} étoile${n>1?'s':''} sur 5" aria-pressed="${a.rating===n}">★</button>`).join('');$('#rating').dataset.value=String(a.rating||0);}$('#clear-rating').hidden=!a.rating;
  const running=state.running.includes(a.id),pending=state.pending.includes(a.id);$('#detail-play').disabled=running||pending;$('#detail-play').textContent=running?'En cours de jeu':pending?'Démarrage…':'▷ Jouer';
}
async function saveNotes(){clearTimeout(noteTimer);const id=detailId;if(!id)return true;const a=state.apps.find(a=>a.id===id),notes=$('#game-notes').value;if(a?.notes===notes)return true;$('#save-state').textContent='Enregistrement…';const ok=await patch(id,{notes});if(detailId===id)$('#save-state').textContent=ok?($('#game-notes').value===notes?'Enregistré':'Modifications en cours…'):'Échec de l’enregistrement';return ok;}
async function closeGame(){if(await saveNotes()){$('#game-dialog').close();detailId=null;}}
$('#game-notes').addEventListener('input',()=>{clearTimeout(noteTimer);$('#save-state').textContent='Modifications en cours…';noteTimer=setTimeout(saveNotes,650);});$('#close-game').onclick=closeGame;$('#game-dialog').addEventListener('cancel',e=>{e.preventDefault();void closeGame();});
async function launchGame(id){const next=await call('launch',id);if(next)accept(next);}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.open)openGame(b.dataset.open);
  if(b.dataset.play){b.disabled=true;await launchGame(b.dataset.play);renderUsage();}
  if(b.dataset.filter){window.showOrbitPage?.('library');filter=b.dataset.filter;sourceFilter='';render();}
  if(b.dataset.source){window.showOrbitPage?.('library');sourceFilter=sourceFilter===b.dataset.source?'':b.dataset.source;filter='all';render();}
  if(b.dataset.favorite){const a=state.apps.find(a=>a.id===b.dataset.favorite);await patch(a.id,{favorite:!a.favorite});}
  if(b.dataset.rate&&detailId){const a=state.apps.find(a=>a.id===detailId),rating=Number(b.dataset.rate);await patch(detailId,{rating:a.rating===rating?null:rating});}
});
$('#detail-favorite').onclick=async()=>{const a=state.apps.find(a=>a.id===detailId);if(a)await patch(a.id,{favorite:!a.favorite});};$('#clear-rating').onclick=()=>patch(detailId,{rating:null});$('#game-progress').onchange=()=>patch(detailId,{progress:$('#game-progress').value});
$('#preferred-installation').onchange=()=>patch(detailId,{preferredInstallation:Number($('#preferred-installation').value)});
$('#choose-cover').onclick=async()=>{const cover=await call('coverChoose',detailId);if(cover?.data){coverCache.set(detailId,cover);applyCover(detailId,cover);}};
$('#refresh-cover').onclick=async()=>{const id=detailId;$('#refresh-cover').disabled=true;await loadCover(id,true);$('#refresh-cover').disabled=false;if(!coverCache.get(id))toast('Aucune pochette trouvée avec certitude. Vous pouvez choisir une image.');};
$('#relink').onclick=async()=>{const next=await call('relink',detailId);if(next)accept(next);};
$('#remove-game').onclick=async()=>{const id=detailId;if(!await saveNotes())return;const next=await call('remove',id);if(next){$('#game-dialog').close();detailId=null;accept(next);toast('Jeu retiré de la bibliothèque. Il reste installé sur votre PC.');}};
function scanningState(active,message=''){scanning=active;$('#scan').textContent=active?'× Annuler l’analyse':'↻ Synchroniser mes jeux';$('#scan-progress').textContent=message;}
async function scan(){if(scanning){await call('scanCancel');return;}scanningState(true,'Recherche de vos bibliothèques…');const result=await call('scan');scanningState(false);if(result?.state){accept(result.state);if(native)toast(`${result.added} nouveau(x) jeu(x) · ${result.summary?.volumes||0} volume(s) analysé(s).${result.summary?.warnings?.length?' Certains emplacements sont inaccessibles.':''}`);}}
$('#scan').onclick=$('#empty-scan').onclick=scan;$('#add').onclick=$('#empty-add').onclick=async()=>{const next=await call('add');if(next)accept(next);};
$('#collection-filter').onchange=()=>{filter=$('#collection-filter').value;sourceFilter='';render();};$('#search').oninput=render;$('#sort').onchange=render;$('#list-view').onclick=()=>{const list=$('#games').classList.toggle('list');$('#list-view').setAttribute('aria-pressed',String(list));};
$('#open-settings').onclick=()=>{renderFolders();window.selectPreference?.('general');void window.refreshDisplays?.();$('#settings-dialog').showModal();};$('#close-settings').onclick=()=>$('#settings-dialog').close();
function renderFolders(){$('#library-folders').innerHTML=state.libraryFolders.map(p=>`<p>${escape(p)}</p>`).join('');}
$('#add-folder').onclick=async()=>{const next=await call('addFolder');if(next){accept(next);renderFolders();toast('Dossier ajouté. Synchronisez vos jeux pour le parcourir.');}};
async function setting(changes){const next=await call('settings',changes);if(next)accept(next);}
$('#theme').onchange=()=>setting({theme:$('#theme').value});$('#motion').onchange=()=>setting({motion:$('#motion').checked});$('#auto-covers').onchange=()=>{coverCache.clear();void setting({autoCovers:$('#auto-covers').checked});};$('#auto-scan').onchange=()=>setting({autoScan:$('#auto-scan').checked});
matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyTheme);
window.addEventListener('pagehide',()=>{if(detailId)void saveNotes();});
window.orbitFlushNotes=async()=>await saveNotes()&&await (window.flushDashboard?.()??true);
if(window.orbit?.onBeforeClose)window.orbit.onBeforeClose(async()=>{const ok=await window.orbitFlushNotes();try{await window.orbit.closeReady(ok);}catch{}});
if(window.orbit?.onLibrary)window.orbit.onLibrary(accept);
if(window.orbit?.onScanProgress)window.orbit.onScanProgress(p=>scanningState(true,p.message||'Lecture des installations…'));
if(window.orbit?.onScanFinished)window.orbit.onScanFinished(result=>{scanningState(false);if(result.state)accept(result.state);if(result.error)toast(result.error);});
if(window.orbit?.onUsage)window.orbit.onUsage(s=>{state.running=s.running||[];state.pending=s.pending||[];state.paused=s.paused||[];let recentChanged=false;for(const value of s.apps||[]){const a=state.apps.find(a=>a.id===value.id);if(a){if(a.lastUsed!==value.lastUsed)recentChanged=true;Object.assign(a,value);}}$('#usage-notice').textContent='';if(recentChanged&&($('#sort').value==='recent'||filter==='recent'))render();else renderUsage();});
if(window.orbit?.onUsageError)window.orbit.onUsageError(message=>$('#usage-notice').textContent=message);
call('library').then(next=>{if(next)accept(next);if(window.orbit?.ready)void window.orbit.ready();});

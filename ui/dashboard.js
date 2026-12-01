let dashboardData={notes:'',tasks:[],events:[],spotify:''},dashboardLoaded=false,dashboardTimer,dashboardQueue=Promise.resolve(true),dashboardDirty=false;
window.showOrbitPage=page=>{const home=page==='dashboard';$('#dashboard').hidden=!home;$('#library-page').hidden=home;$('#go-dashboard').classList.toggle('active',home);document.querySelector('#navigation [data-filter=all]').classList.toggle('active',!home);if(home)document.querySelectorAll('[data-filter],[data-source]').forEach(b=>b.classList.remove('active'));};
function dashboardClock(){const date=new Date();$('#clock-time').textContent=date.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});$('#clock-time').dateTime=date.toISOString();$('#today-date').textContent=date.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});}
dashboardClock();setInterval(dashboardClock,1000);
function saveDashboard(changes){
  Object.assign(dashboardData,changes);const payload=structuredClone(changes);$('#dashboard-save').textContent='Enregistrement…';
  const job=dashboardQueue.catch(()=>{}).then(async()=>{try{if(native)await window.orbit.dashboard(payload);else{state.dashboard={...dashboardData};localStorage.setItem('orbit-gaming-preview',JSON.stringify(state));}$('#dashboard-save').textContent='Enregistré';return true;}catch(error){$('#dashboard-save').textContent='Échec · réessayer';toast(error.message);return false;}});dashboardQueue=job;return job;
}
window.flushDashboard=async()=>{clearTimeout(dashboardTimer);if(dashboardDirty||$('#dashboard-notes').value!==dashboardData.notes){const notes=$('#dashboard-notes').value;const ok=await saveDashboard({notes});if(!ok)return false;dashboardDirty=$('#dashboard-notes').value!==notes;if(dashboardDirty)return window.flushDashboard();}return (await dashboardQueue)!==false;};
window.renderDashboard=()=>{
  if(!dashboardLoaded){dashboardData={notes:'',tasks:[],events:[],spotify:'',...state.dashboard};$('#dashboard-notes').value=dashboardData.notes;dashboardLoaded=true;renderPersonalWidgets();}
  const games=[...state.apps].sort((a,b)=>(b.lastUsed||0)-(a.lastUsed||0)).slice(0,3);
  const favorites=state.apps.filter(a=>a.favorite).sort((a,b)=>(b.lastUsed||0)-(a.lastUsed||0)||a.name.localeCompare(b.name,'fr')).slice(0,8);
  $('#resume-games').innerHTML=games.length?games.map(dashboardGameRow).join(''):'<p class="muted">Votre collection vous attend.</p><button id="dashboard-first-scan">Retrouver mes jeux</button>';
  $('#favorite-games').innerHTML=favorites.length?favorites.map(dashboardGameRow).join(''):'<p class="widget-empty">Retrouvez vos jeux préférés ici. Cliquez sur l’étoile d’un jeu pour l’ajouter.</p>';
  $('#dashboard-first-scan')?.addEventListener('click',()=>{$('#scan').click();showOrbitPage('library');});
  for(const a of [...games,...favorites]){const cover=coverCache.get(a.id);if(cover?.data)applyDashboardCover(a.id,cover);else loadCover(a.id);}
  $('#gaming-summary').textContent=`${state.apps.length} jeux · ${state.apps.filter(a=>a.progress==='playing').length} en cours · ${state.apps.filter(a=>a.progress==='completed').length} terminés`;
};
function applyDashboardCover(id,cover){if(!cover?.data)return;for(const img of document.querySelectorAll(`[data-resume-cover="${CSS.escape(id)}"]`)){img.onload=()=>img.classList.add('loaded');img.onerror=()=>img.classList.remove('loaded');img.src=cover.data;}}
const originalApplyCover=applyCover;applyCover=(id,cover)=>{originalApplyCover(id,cover);applyDashboardCover(id,cover);};
function renderPersonalWidgets(){
  $('#task-count').textContent=`${dashboardData.tasks.filter(t=>t.done).length}/${dashboardData.tasks.length}`;
  $('#dashboard-tasks').innerHTML=dashboardData.tasks.map(t=>`<div class="task-row"><label><input type="checkbox" data-task="${escape(t.id)}" ${t.done?'checked':''}><span>${escape(t.text)}</span></label><button data-delete-task="${escape(t.id)}" aria-label="Supprimer la tâche">×</button></div>`).join('')||'<p class="widget-empty">L’esprit libre. Rien à faire pour le moment.</p>';
  const events=[...dashboardData.events].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  $('#dashboard-events').innerHTML=events.map(e=>{const d=new Date(e.date);return `<div class="event-row ${d<Date.now()?'past':''}"><time>${d.toLocaleDateString('fr-FR',{day:'2-digit',month:'short'})}<small>${d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</small></time><span>${escape(e.title)}</span><button data-delete-event="${escape(e.id)}" aria-label="Supprimer l’événement">×</button></div>`;}).join('')||'<p class="widget-empty">Une journée à écrire.</p>';
  window.renderSpotify?.();
}
$('#go-dashboard').onclick=()=>showOrbitPage('dashboard');$('#show-library').onclick=()=>showOrbitPage('library');
$('#dashboard-notes').addEventListener('input',()=>{dashboardDirty=true;$('#dashboard-save').textContent='Modifications…';clearTimeout(dashboardTimer);dashboardTimer=setTimeout(()=>void window.flushDashboard(),600);});
$('#task-form').onsubmit=async e=>{e.preventDefault();const text=$('#task-text').value.trim();if(!text)return;const previous=structuredClone(dashboardData.tasks);if(await saveDashboard({tasks:[...previous,{id:crypto.randomUUID(),text,done:false}]}))$('#task-text').value='';else dashboardData.tasks=previous;renderPersonalWidgets();};
$('#event-form').onsubmit=async e=>{e.preventDefault();const title=$('#event-title').value.trim(),date=new Date($('#event-date').value);if(!title||!Number.isFinite(date.getTime()))return;const previous=structuredClone(dashboardData.events);if(await saveDashboard({events:[...previous,{id:crypto.randomUUID(),title,date:date.toISOString()}]}))e.target.reset();else dashboardData.events=previous;renderPersonalWidgets();};

document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.service){if(native)await call('service',b.dataset.service);else window.open({gmail:'https://mail.google.com/',calendar:'https://calendar.google.com/',spotify:'https://open.spotify.com/'}[b.dataset.service],'_blank','noopener');}for(const [attr,key] of [['deleteTask','tasks'],['deleteEvent','events']])if(b.dataset[attr]){const previous=structuredClone(dashboardData[key]);if(!await saveDashboard({[key]:previous.filter(x=>x.id!==b.dataset[attr])}))dashboardData[key]=previous;renderPersonalWidgets();}});
document.addEventListener('change',async e=>{if(e.target.dataset.task){const previous=structuredClone(dashboardData.tasks);if(!await saveDashboard({tasks:previous.map(t=>t.id===e.target.dataset.task?{...t,done:e.target.checked}:t)}))dashboardData.tasks=previous;renderPersonalWidgets();}});
showOrbitPage('dashboard');

if(window.orbitLibraryReady)window.renderDashboard();

document.querySelector('.window-drag').ondblclick=()=>{if(native)void call('windowControl','maximize');};document.querySelectorAll('[data-window]').forEach(b=>b.onclick=()=>{if(native)void call('windowControl',b.dataset.window);});

function dashboardGameRow(a){return `<div class="resume-game"><button class="resume-art" data-open="${escape(a.id)}" aria-label="Voir ${escape(a.name)}"><img data-resume-cover="${escape(a.id)}" alt=""><span>${escape(a.name.slice(0,2))}</span></button><div><button class="resume-title" data-open="${escape(a.id)}">${escape(a.name)}</button><small>${escape(duration(a.seconds))}</small></div><button class="dashboard-star" data-favorite="${escape(a.id)}" aria-label="${a.favorite?'Retirer des favoris':'Ajouter aux favoris'}" aria-pressed="${Boolean(a.favorite)}">${a.favorite?'★':'☆'}</button><button class="resume-play" data-play="${escape(a.id)}" aria-label="Jouer à ${escape(a.name)}">▷</button></div>`;}
$('#show-favorites').onclick=()=>{showOrbitPage('library');$('#collection-filter').value='favorites';$('#collection-filter').dispatchEvent(new Event('change'));};

function spotifyCanonical(value){const match=String(value||'').trim().match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track|episode)\/([A-Za-z0-9]+)(?:\?[^\s]*)?$/);return match?`https://open.spotify.com/${match[1]}/${match[2]}`:null;}
window.renderSpotify=()=>{
  const selected=spotifyCanonical(dashboardData.spotify)||'';dashboardData.spotify=selected;
  dashboardData.spotifyLinks??=selected?[{id:'legacy-spotify',name:'Mon lien Spotify',url:selected}]:[];
  const links=dashboardData.spotifyLinks;
  $('#spotify-saved').innerHTML=links.length?links.map(link=>`<option value="${escape(link.id)}">${escape(link.name)}</option>`).join(''):'<option value="">Aucun lien enregistré</option>';
  $('#spotify-saved').value=links.find(link=>link.url===selected)?.id||'';$('#spotify-saved').disabled=!links.length;
  for(const id of ['spotify-open','spotify-delete','spotify-rename'])$('#'+id).disabled=!selected;
  window.refreshSpotifyControls?.();
  if(window.spotifyConnected){$('#spotify-player').hidden=true;$('#spotify-player').replaceChildren();$('#spotify-player').dataset.src='';return;}$('#spotify-player').hidden=false;
  const match=selected.match(/^https:\/\/open\.spotify\.com\/(playlist|album|track|episode)\/([A-Za-z0-9]+)$/),src=match?`https://open.spotify.com/embed/${match[1]}/${match[2]}?theme=0`:'';
  if($('#spotify-player').dataset.src!==src){const player=$('#spotify-player');player.dataset.src=src;player.replaceChildren();if(src){const frame=document.createElement('iframe');frame.src=src;frame.title='Lecteur Spotify';frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';frame.height='152';frame.loading='lazy';player.append(frame);}else player.innerHTML='<div class="music-idle"><span>♫</span><p>Un peu de musique,<br>pour la suite.</p></div>';}
};
let spotifySaving=false;
async function saveSpotify(changes){
  if(spotifySaving)return false;spotifySaving=true;document.querySelectorAll('.spotify-selection button,.spotify-selection select,#spotify-form button').forEach(b=>b.disabled=true);const previous={spotify:dashboardData.spotify,spotifyLinks:structuredClone(dashboardData.spotifyLinks||[])};$('#spotify-save-status').textContent='Enregistrement…';
  try{const ok=await saveDashboard(changes);if(!ok)Object.assign(dashboardData,previous);window.renderSpotify();$('#spotify-save-status').textContent=ok?'Enregistré sur ce PC.':'Échec de l’enregistrement. Réessayez.';return ok;}finally{spotifySaving=false;window.renderSpotify();$('#spotify-form button').disabled=false;}
}
$('#spotify-form').onsubmit=async e=>{e.preventDefault();if(spotifySaving)return;const url=spotifyCanonical($('#spotify-link').value);if(!url){toast('Collez un lien Spotify de playlist, album, titre ou épisode.');return;}const links=structuredClone(dashboardData.spotifyLinks||[]),existing=links.find(link=>link.url===url),name=$('#spotify-name').value.trim();if(existing){if(name)existing.name=name;}else{if(links.length>=50){toast('Vous pouvez enregistrer jusqu’à 50 liens Spotify.');return;}const type=url.includes('/playlist/')?'Playlist':'Lien Spotify';links.push({id:crypto.randomUUID(),name:name||`${type} ${links.length+1}`,url});}if(await saveSpotify({spotify:url,spotifyLinks:links})){$('#spotify-form').reset();$('.spotify-add').open=false;}};
$('#spotify-saved').onchange=async()=>{const link=(dashboardData.spotifyLinks||[]).find(x=>x.id===$('#spotify-saved').value);if(link)await saveSpotify({spotify:link.url});};
$('#spotify-delete').onclick=async()=>{const links=(dashboardData.spotifyLinks||[]).filter(link=>link.url!==dashboardData.spotify);await saveSpotify({spotify:links[0]?.url||'',spotifyLinks:links});};
$('#spotify-rename').onclick=()=>{const link=(dashboardData.spotifyLinks||[]).find(x=>x.url===dashboardData.spotify);if(link){$('.spotify-add').open=true;$('#spotify-name').value=link.name;$('#spotify-link').value=link.url;$('#spotify-name').focus();$('#spotify-name').select();}};
$('#spotify-open').onclick=async()=>{if(native)await call('spotifyOpen');else{const url=spotifyCanonical(dashboardData.spotify);if(url)window.open(url,'_blank','noopener');}};
if(dashboardLoaded)window.renderSpotify();

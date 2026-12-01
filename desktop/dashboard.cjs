function spotifyUrl(value){
  if(typeof value!=='string'||value.length>2048)return null;
  const match=value.trim().match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track|episode)\/([A-Za-z0-9]+)(?:\?[^\s]*)?$/);
  return match?`https://open.spotify.com/${match[1]}/${match[2]}`:null;
}
function validateDashboard(value){
  if(typeof value.notes!=='string'||value.notes.length>50000)throw Error('Notes trop longues');
  if(!Array.isArray(value.tasks)||value.tasks.length>300||!Array.isArray(value.events)||value.events.length>300)throw Error('Liste trop longue');
  const tasks=value.tasks.map(t=>{if(typeof t.id!=='string'||typeof t.text!=='string'||!t.text.trim()||t.text.length>500)throw Error('Tâche invalide');return {id:t.id.slice(0,100),text:t.text,done:t.done===true};});
  const events=value.events.map(e=>{if(typeof e.id!=='string'||typeof e.title!=='string'||!e.title.trim()||e.title.length>500||!Number.isFinite(Date.parse(e.date)))throw Error('Événement invalide');return {id:e.id.slice(0,100),title:e.title,date:new Date(e.date).toISOString()};});
  if(typeof value.spotify!=='string'||value.spotify&&!spotifyUrl(value.spotify))throw Error('Lien Spotify invalide');
  const spotify=value.spotify?spotifyUrl(value.spotify):'';
  const input=value.spotifyLinks??(spotify?[{id:'legacy-spotify',name:'Mon lien Spotify',url:spotify}]:[]);
  if(!Array.isArray(input)||input.length>50)throw Error('50 liens Spotify maximum');
  const ids=new Set(),urls=new Set();const spotifyLinks=input.map(link=>{
    const url=spotifyUrl(link.url);if(typeof link.id!=='string'||!link.id.trim()||link.id.length>100||typeof link.name!=='string'||!link.name.trim()||link.name.length>80||!url||ids.has(link.id)||urls.has(url))throw Error('Lien Spotify enregistré invalide ou dupliqué');
    ids.add(link.id);urls.add(url);return {id:link.id,name:link.name.trim(),url};
  });
  // Preserve an old selected link when a notes/task update first upgrades its list.
  if(spotify&&!urls.has(spotify)){if(spotifyLinks.length>=50)throw Error('La sélection Spotify doit appartenir aux liens enregistrés');let id='legacy-spotify';while(ids.has(id))id+='-1';spotifyLinks.push({id,name:'Mon lien Spotify',url:spotify});}
  return {notes:value.notes,tasks,events,spotify,spotifyLinks};
}
module.exports={validateDashboard,spotifyUrl};

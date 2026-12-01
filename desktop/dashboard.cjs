function validateDashboard(value){
  if(typeof value.notes!=='string'||value.notes.length>50000)throw Error('Notes trop longues');
  if(!Array.isArray(value.tasks)||value.tasks.length>300||!Array.isArray(value.events)||value.events.length>300)throw Error('Liste trop longue');
  const tasks=value.tasks.map(t=>{if(typeof t.id!=='string'||typeof t.text!=='string'||!t.text.trim()||t.text.length>500)throw Error('Tâche invalide');return {id:t.id.slice(0,100),text:t.text,done:t.done===true};});
  const events=value.events.map(e=>{if(typeof e.id!=='string'||typeof e.title!=='string'||!e.title.trim()||e.title.length>500||!Number.isFinite(Date.parse(e.date)))throw Error('Événement invalide');return {id:e.id.slice(0,100),title:e.title,date:new Date(e.date).toISOString()};});
  if(typeof value.spotify!=='string'||value.spotify&&!/^https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track|episode)\/[A-Za-z0-9]+(?:\?[^\s]*)?$/.test(value.spotify))throw Error('Lien Spotify invalide');
  return {notes:value.notes,tasks,events,spotify:value.spotify};
}
module.exports={validateDashboard};

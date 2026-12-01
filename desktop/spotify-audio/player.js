let player,stopped=false;
const report=value=>{if(!stopped)window.orbitAudio.report(value);};
window.orbitAudioActivate=async()=>{if(!player)throw Error('Lecteur indisponible.');await player.activateElement();};
let commandDepth=0,activity=0,stateRevision=0;
async function audioState(){const revision=++stateRevision;const [state,volume]=await Promise.all([player.getCurrentState(),player.getVolume()]);return {state,volume,revision};}
window.orbitAudioCommand=async(action,value)=>{
  if(!player||stopped)throw Error('Lecteur indisponible.');commandDepth++;activity++;
  try{const methods={play:'resume',pause:'pause',next:'nextTrack',previous:'previousTrack',seek:'seek',volume:'setVolume'};
    if(action!=='state'){const method=methods[action];if(!method)throw Error('Commande indisponible.');await player[method](...(action==='volume'?[value/100]:action==='seek'?[value]:[]));}
    return await audioState();
  }finally{commandDepth--;}
};
window.onSpotifyWebPlaybackSDKReady=async()=>{
  try{
    await navigator.requestMediaKeySystemAccess('com.widevine.alpha',[{initDataTypes:['cenc'],audioCapabilities:[{contentType:'audio/mp4; codecs="mp4a.40.2"'}]}]);
    if(stopped)return;
    player=new Spotify.Player({name:'Orbit',getOAuthToken:callback=>{window.orbitAudio.token().then(token=>{if(!stopped)callback(token);}).catch(()=>report({type:'error',code:'authentication_error'}));},volume:0.5,enableMediaSession:true});
    player.addListener('ready',({device_id})=>report({type:'ready',deviceId:device_id}));
    player.addListener('not_ready',()=>report({type:'not_ready'}));
    player.addListener('player_state_changed',async state=>{if(commandDepth)return;const current=activity,revision=++stateRevision;try{const volume=await player.getVolume();if(!commandDepth&&current===activity)report({type:'state',state,volume,revision});}catch{}});
    for(const code of ['initialization_error','authentication_error','account_error','playback_error','autoplay_failed'])player.addListener(code,()=>report({type:'error',code}));
    if(!await player.connect())report({type:'error',code:'sdk_error'});
  }catch{report({type:'error',code:'drm_error'});}
};
window.addEventListener('error',event=>{if(event.target?.src==='https://sdk.scdn.co/spotify-player.js')report({type:'error',code:'sdk_error'});},true);
window.addEventListener('unload',()=>{stopped=true;player?.disconnect();});

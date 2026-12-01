let player,stopped=false;
const report=value=>{if(!stopped)window.orbitAudio.report(value);};
window.orbitAudioActivate=async()=>{if(!player)throw Error('Lecteur indisponible.');await player.activateElement();};
window.onSpotifyWebPlaybackSDKReady=async()=>{
  try{
    await navigator.requestMediaKeySystemAccess('com.widevine.alpha',[{initDataTypes:['cenc'],audioCapabilities:[{contentType:'audio/mp4; codecs="mp4a.40.2"'}]}]);
    if(stopped)return;
    player=new Spotify.Player({name:'Orbit',getOAuthToken:callback=>{window.orbitAudio.token().then(token=>{if(!stopped)callback(token);}).catch(()=>report({type:'error',code:'authentication_error'}));},volume:0.5,enableMediaSession:true});
    player.addListener('ready',({device_id})=>report({type:'ready',deviceId:device_id}));
    player.addListener('not_ready',()=>report({type:'not_ready'}));
    player.addListener('player_state_changed',()=>report({type:'state'}));
    for(const code of ['initialization_error','authentication_error','account_error','playback_error','autoplay_failed'])player.addListener(code,()=>report({type:'error',code}));
    if(!await player.connect())report({type:'error',code:'sdk_error'});
  }catch{report({type:'error',code:'drm_error'});}
};
window.addEventListener('error',event=>{if(event.target?.src==='https://sdk.scdn.co/spotify-player.js')report({type:'error',code:'sdk_error'});},true);
window.addEventListener('unload',()=>{stopped=true;player?.disconnect();});

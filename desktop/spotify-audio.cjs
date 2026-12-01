const {EventEmitter}=require('node:events');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomBytes}=require('node:crypto');

const SDK_SCOPES=['streaming','user-read-email','user-read-private'];
function streamingAllowed(tokens){return SDK_SCOPES.every(scope=>(tokens?.scope||'').split(' ').includes(scope));}
function acceptsSender(event,window,url){return Boolean(window&&!window.isDestroyed()&&event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame&&event.senderFrame.url===url);}
function deadline(promise,ms,message){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);timer.unref?.();})]).finally(()=>clearTimeout(timer));}

// This renderer is a dedicated audio process. It never receives Orbit's preload,
// refresh token, Google credentials or filesystem access.
class SpotifyAudio extends EventEmitter{
  constructor({electron,service}){super();this.electron=electron;this.service=service;this.state={phase:'idle',deviceId:'',error:'',drm:false};this.epoch=0;this.handlers=false;}
  snapshot(){return {...this.state};}
  update(changes){Object.assign(this.state,changes);this.emit('state',this.snapshot());}
  bind(){if(this.handlers)return;this.handlers=true;const {ipcMain}=this.electron;
    ipcMain.handle('spotify-audio:token',async event=>{this.assertSender(event);if(!streamingAllowed(this.service.tokens))throw Error('Reconnectez Spotify pour autoriser le streaming.');const epoch=this.epoch,token=await this.service.accessToken();this.assertSender(event);if(epoch!==this.epoch)throw Error('Lecteur arrêté.');return token;});
    ipcMain.on('spotify-audio:event',(event,value)=>{if(!acceptsSender(event,this.window,this.url))return;this.report(value);});
  }
  assertSender(event){if(!acceptsSender(event,this.window,this.url))throw Error('Accès au lecteur refusé.');}
  report(value){if(!value||typeof value!=='object')return;
    if(value.type==='ready'&&typeof value.deviceId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value.deviceId)){this.update({phase:'ready',deviceId:value.deviceId,error:''});}
    else if(value.type==='not_ready'){this.update({phase:'offline',deviceId:'',error:'Le lecteur Orbit est hors ligne. Relancez le lecteur.'});}
    else if(value.type==='state'){this.acceptPlayback(value);}
    else if(value.type==='error'){const errors={initialization_error:'Le moteur audio protégé n’a pas pu démarrer. Vérifiez le composant Widevine et redémarrez Orbit.',authentication_error:'Reconnectez Spotify pour autoriser la lecture dans Orbit.',account_error:'Spotify Premium et l’autorisation Web Playback SDK sont nécessaires.',playback_error:'Spotify a refusé la lecture audio. Vérifiez la connexion et la signature DRM de cette version.',autoplay_failed:'Cliquez sur Écouter dans Orbit pour activer le son.',sdk_error:'Le SDK Spotify n’a pas pu être chargé. Vérifiez votre connexion.',drm_error:'Widevine n’est pas disponible. Redémarrez Orbit après son téléchargement.'};this.update({phase:'error',deviceId:'',error:errors[value.code]||'Le lecteur Spotify a rencontré une erreur.'});}
  }
  start(){if(this.state.phase==='ready')return Promise.resolve(this.snapshot());if(this.starting)return this.starting;
    const epoch=++this.epoch;const job=this.open(epoch).catch(async error=>{if(epoch===this.epoch){await this.closeResources();this.update({phase:'error',deviceId:'',error:error.message});}throw error;}).finally(()=>{if(this.starting===job)this.starting=null;});this.starting=job;return job;
  }
  async open(epoch){if(!streamingAllowed(this.service.tokens))throw Error('Reconnectez Spotify pour autoriser le streaming dans Orbit.');await this.closeResources();if(epoch!==this.epoch)throw Error('Lecteur arrêté.');this.playbackRevision=0;this.service.localStateAt=0;this.update({phase:'drm',error:'',deviceId:''});
    const {components,BrowserWindow,session}=this.electron;if(!components?.whenReady)throw Error('Cette version d’Orbit ne contient pas le moteur Widevine. Installez la version audio compatible.');
    await deadline(components.whenReady(),90000,'Le téléchargement de Widevine prend trop de temps. Vérifiez Internet et redémarrez Orbit.');if(epoch!==this.epoch)throw Error('Lecteur arrêté.');this.update({drm:true,phase:'loading'});
    this.bind();const root='/'+randomBytes(24).toString('hex')+'/';const assets=new Map();for(const name of ['player.html','player.js'])assets.set(root+name,await fs.readFile(path.join(__dirname,'spotify-audio',name)));
    if(epoch!==this.epoch)throw Error('Lecteur arrêté.');const server=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' https://sdk.scdn.co; connect-src https://*.spotify.com wss://*.spotify.com https://*.scdn.co; frame-src https://sdk.scdn.co; media-src blob: https:; img-src data: https://*.scdn.co; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");if(req.headers.host!==this.host||req.method!=='GET'||!assets.has(req.url)){res.writeHead(404).end();return;}res.setHeader('Content-Type',req.url.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');res.end(assets.get(req.url));});this.server=server;
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});if(epoch!==this.epoch)throw Error('Lecteur arrêté.');this.host='127.0.0.1:'+server.address().port;this.url='http://'+this.host+root+'player.html';
    const audioSession=session.fromPartition('persist:orbit-spotify-audio');audioSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));audioSession.setPermissionCheckHandler(()=>false);
    this.window=new BrowserWindow({show:false,width:300,height:200,webPreferences:{session:audioSession,preload:path.join(__dirname,'spotify-audio-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}});
    const wc=this.window.webContents;wc.setWindowOpenHandler(()=>({action:'deny'}));wc.on('will-navigate',event=>event.preventDefault());wc.on('will-attach-webview',event=>event.preventDefault());wc.on('render-process-gone',()=>{if(epoch===this.epoch)this.update({phase:'error',deviceId:'',error:'Le lecteur audio s’est arrêté. Relancez-le.'});});
    const ready=new Promise((resolve,reject)=>{const listener=state=>{if(state.phase==='ready'){cleanup();resolve(state);}else if(state.phase==='error'||state.phase==='idle'){cleanup();reject(Error(state.error||'Lecteur arrêté.'));}};const cleanup=()=>this.removeListener('state',listener);this.on('state',listener);this.cancelReady=()=>{cleanup();reject(Error('Lecteur arrêté.'));};});ready.catch(()=>{});
    await this.window.loadURL(this.url);try{return await deadline(ready,45000,'Spotify ne répond pas. Relancez le lecteur audio.');}finally{this.cancelReady?.();this.cancelReady=null;}
  }
  async activate(){if(!this.window||this.window.isDestroyed()||this.state.phase!=='ready')throw Error('Activez d’abord le lecteur Orbit.');await this.window.webContents.executeJavaScript('window.orbitAudioActivate()',true);}
  async command(action,value){
    if(!['play','pause','next','previous','seek','volume','state'].includes(action))throw Error('Commande audio inconnue.');
    if(action==='volume'&&(!Number.isInteger(value)||value<0||value>100)||action==='seek'&&(!Number.isInteger(value)||value<0))throw Error('Valeur audio invalide.');
    if(!this.window||this.window.isDestroyed()||this.state.phase!=='ready')throw Error('Le lecteur intégré est indisponible.');const epoch=this.epoch;
    const result=await this.window.webContents.executeJavaScript('window.orbitAudioCommand('+JSON.stringify(action)+','+JSON.stringify(value??null)+')',true);
    if(epoch!==this.epoch)throw Error('Lecteur arrêté.');this.acceptPlayback(result);return result;
  }
  acceptPlayback(value){if(!Number.isSafeInteger(value?.revision)||value.revision<1||value.revision<=(this.playbackRevision||0))return;this.playbackRevision=value.revision;this.service.acceptLocalState?.(value.state,value.volume);}
  async closeResources(){this.cancelReady?.();this.cancelReady=null;if(this.window&&!this.window.isDestroyed())this.window.destroy();this.window=null;const server=this.server;this.server=null;if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}this.url='';}
  async stop(){this.epoch++;this.starting=null;await this.closeResources();this.playbackRevision=0;this.update({phase:'idle',deviceId:'',error:''});return this.snapshot();}
  async dispose(){await this.stop();if(this.handlers){this.electron.ipcMain.removeHandler('spotify-audio:token');this.electron.ipcMain.removeAllListeners('spotify-audio:event');this.handlers=false;}}
}
module.exports={SpotifyAudio,SDK_SCOPES,streamingAllowed,acceptsSender};

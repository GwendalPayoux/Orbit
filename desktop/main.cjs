const {app,BrowserWindow,ipcMain,dialog,shell,Notification,safeStorage,screen}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {spawn}=require('node:child_process');
const {deduplicateGames,discoverGames,mergeGames,migrateGaming,reconcileInstalled,editGame,allowedLaunch}=require('./games.cjs');
const {CoverService}=require('./covers.cjs');
const {listProcesses,UsageTracker}=require('./processes.cjs');
const {displayOptions,startupPlacement,applyPlacement,validateWindowSettings}=require('./window-placement.cjs');
const {UpdateService}=require('./updater.cjs');
if(!app.isPackaged&&process.env.ORBIT_TEST_USER_DATA)app.setPath('userData',process.env.ORBIT_TEST_USER_DATA);
let state,win,updates,covers,google,googleTimer,spotifyService,spotifyAudio,spotifyTimer,scanController,pollTimer,quitting=false,polling=false;
let rendererReady=false,closePending=false;
let queue=Promise.resolve();const tracker=new UsageTracker(),notifications=new Set();
const file=()=>path.join(app.getPath('userData'),'library.json');
async function save(){await fs.writeFile(file()+'.tmp',JSON.stringify(state,null,2));await fs.rename(file()+'.tmp',file());}
function enqueue(fn){const result=queue.then(fn);queue=result.catch(()=>{});return result;}
function send(channel,value){if(win&&!win.isDestroyed())win.webContents.send(channel,value);}
function snapshot(){return {...state,legacy:undefined,running:[...tracker.sessions.keys()],pending:[...tracker.pending.keys()],paused:[...tracker.paused]};}
function item(id){const game=state.apps.find(a=>a.id===id);if(!game)throw Error('Jeu introuvable');return game;}
function handle(channel,fn,serialized=true){ipcMain.handle(channel,(event,...args)=>{
  if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Accès refusé');
  if((quitting||updates?.status.phase==='installing')&&!channel.startsWith('updates:')&&!channel.startsWith('window:'))throw Error('Orbit prépare son redémarrage');
  return serialized?enqueue(()=>fn(...args)):fn(...args);
});}
function finishQuit(){if(quitting)return;quitting=true;scanController?.abort();clearInterval(pollTimer);enqueue(async()=>{tracker.checkpoint(state.apps);await save();}).then(()=>app.quit(),()=>{quitting=false;closePending=false;dialog.showErrorBox('Enregistrement impossible','Orbit reste ouvert pour conserver vos notes. Vérifiez l’espace disque.');pollTimer=setInterval(()=>void poll(),3000);});}
function requestQuit(){if(closePending||quitting)return;closePending=true;if(!rendererReady||!win||win.isDestroyed()||updates?.status.phase==='installing')finishQuit();else send('window:flush');}
function processTargets(game){
  game.hidden=game.installed===false;
  const installations=game.installations||[];game.executable=installations[game.preferredInstallation||0]?.executable||installations.find(i=>i.executable)?.executable||game.executable||'';
  game.processExecutable=game.executable;game.trackingUnsupported=!game.executable;
  game.alternateTargets=[...new Set(installations.filter(i=>i.installed!==false).flatMap(i=>[i.executable,...(i.processExecutables||[])])).values()].filter(executable=>executable&&executable!==game.executable).map(executable=>({executable}));
}
async function scan(){
  if(scanController)throw Error('Une analyse est déjà en cours');const controller=new AbortController();scanController=controller;
  send('scan:progress',{message:'Recherche de vos bibliothèques…'});
  try{
    const result=await discoverGames({extraRoots:state.libraryFolders,signal:controller.signal,onProgress:p=>send('scan:progress',p)});
    if(controller.signal.aborted||quitting)throw Error('Analyse annulée');
    return await enqueue(async()=>{if(controller.signal.aborted||quitting||updates?.status.phase==='installing')throw Error('Analyse annulée');const summary=mergeGames(state,result.games,randomUUID);await reconcileInstalled(state,result.games,{uncertain:result.summary.warnings.length>0});state.apps.forEach(processTargets);state.scannedOnce=true;state.lastScan=Date.now();state.scanSummary=result.summary;await save();const response={state:snapshot(),...summary,summary:result.summary};send('library:state',snapshot());send('scan:finished',response);return response;});
  }catch(error){send('scan:finished',{error:controller.signal.aborted?'Analyse annulée':error.message});throw error;}finally{scanController=null;}
}
async function launch(id){
  const game=item(id);if(tracker.sessions.has(id)||tracker.pending.has(id))return snapshot();if(game.installed===false)throw Error('Ce jeu n’est plus disponible sur les disques accessibles');
  const installation=game.installations?.[game.preferredInstallation||0];if(installation?.installed===false)throw Error('Cette installation n’est plus disponible. Choisissez une autre plateforme dans la fiche du jeu.');if(!installation||!allowedLaunch(installation.launch))throw Error('Aucun lancement valide. Choisissez un exécutable dans la fiche du jeu.');
  const target=installation.launch;
  if(target.kind==='uri')await shell.openExternal(target.uri);
  else if(target.kind==='aumid')await new Promise((resolve,reject)=>{const child=spawn('explorer.exe',['shell:AppsFolder\\'+target.aumid],{detached:true,stdio:'ignore',windowsHide:true});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});
  else if(process.platform==='linux'&&target.file.endsWith('.desktop'))await new Promise((resolve,reject)=>{const child=spawn('gio',['launch',target.file],{stdio:'ignore'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Lancement impossible')));});
  else{const error=await shell.openPath(target.file);if(error)throw Error(error);}
  game.lastUsed=Date.now();if(!game.trackingUnsupported)tracker.expect(id);await save();return snapshot();
}
async function poll(){
  if(polling||quitting||updates?.status.phase==='installing')return;polling=true;
  try{const processes=await listProcesses();await enqueue(async()=>{if(quitting||updates?.status.phase==='installing')return;tracker.reconcile(state.apps,processes);send('usage:state',{running:[...tracker.sessions.keys()],pending:[...tracker.pending.keys()],paused:[...tracker.paused],apps:state.apps.map(a=>({id:a.id,seconds:a.seconds,lastUsed:a.lastUsed}))});if(Date.now()-(poll.lastSave||0)>15000){await save();poll.lastSave=Date.now();}});}catch{send('usage:error','Le suivi des processus est momentanément indisponible.');}finally{polling=false;}
}
if(!app.requestSingleInstanceLock())app.quit();
else app.whenReady().then(async()=>{
  app.setAppUserModelId('com.orbit.launcher');
  try{state=JSON.parse(await fs.readFile(file(),'utf8'));}catch(error){if(error.code!=='ENOENT'){dialog.showErrorBox('Bibliothèque illisible','Votre fichier a été conservé.');app.quit();return;}state={apps:[],theme:'dark'};}
  if(!state.gamingVersion)await fs.writeFile(path.join(app.getPath('userData'),'library-before-gaming.json'),JSON.stringify(state,null,2),{flag:'wx'}).catch(error=>{if(error.code!=='EEXIST')throw error;});
  migrateGaming(state);if(!state.dashboardVersion){await fs.writeFile(path.join(app.getPath('userData'),'library-before-dashboard.json'),JSON.stringify(state,null,2),{flag:'wx'}).catch(error=>{if(error.code!=='EEXIST')throw error;});state.dashboardVersion=1;}deduplicateGames(state);state.dashboard||={notes:"",tasks:[],events:[],spotify:""};state.apps.forEach(processTargets);await save();covers=new CoverService(path.join(app.getPath('userData'),'covers'));
  handle('library',()=>snapshot());
  const {GoogleService}=require('./google.cjs');
  google=new GoogleService({folder:path.join(app.getPath('userData'),'google'),secure:{available:()=>safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend()!=='basic_text'),encrypt:text=>safeStorage.encryptString(text),decrypt:bytes=>safeStorage.decryptString(bytes)},openExternal:url=>shell.openExternal(url)});await google.init();google.on('state',value=>send('google:state',value));
  handle('googleStatus',()=>google.snapshot(),false);
  handle('googleConfigure',async()=>{const result=await dialog.showOpenDialog(win,{title:'Configuration OAuth Google — Application de bureau',properties:['openFile'],filters:[{name:'Configuration Google',extensions:['json']}]});if(result.canceled)return google.snapshot();const file=result.filePaths[0];if((await fs.stat(file)).size>65536)throw Error('Fichier de configuration trop volumineux.');let json;try{json=JSON.parse(await fs.readFile(file,'utf8'));}catch{throw Error('Fichier JSON invalide.');}return google.configure(json);},false);
  handle('googleConnect',()=>google.connect(),false);handle('googleCancel',()=>google.cancelConnect(),false);handle('googleSync',()=>google.sync(),false);handle('googleDisconnect',()=>google.disconnect(),false);
  handle('googleOpen',async(kind,id)=>{const data=google.snapshot();if(kind==='mail'){const message=data.mail.items.find(x=>x.id===id);if(!message||!/^[a-f0-9]+$/i.test(message.threadId))throw Error('Message inconnu.');await shell.openExternal('https://mail.google.com/mail/?authuser='+encodeURIComponent(data.mail.account||'')+'#inbox/'+message.threadId);}else if(kind==='event'){const event=data.calendar.items.find(x=>x.id===id);if(!event?.url)throw Error('Événement inconnu.');await shell.openExternal(event.url);}else throw Error('Élément Google inconnu.');return true;},false);
  handle('googleHelp',()=>shell.openExternal('https://console.cloud.google.com/auth/overview'),false);
  handle('googlePermissions',()=>shell.openExternal('https://myaccount.google.com/connections'),false);
  const {SpotifyService}=require('./spotify.cjs');spotifyService=new SpotifyService({folder:path.join(app.getPath('userData'),'spotify'),secure:google.secure,openExternal:url=>shell.openExternal(url)});await spotifyService.init();spotifyService.on('state',value=>send('spotify:state',value));
  const {SpotifyAudio,streamingAllowed}=require('./spotify-audio.cjs');spotifyAudio=new SpotifyAudio({electron:require('electron'),service:spotifyService});spotifyService.audio=spotifyAudio;spotifyAudio.on('state',value=>{spotifyService.emitState();if(value.phase==='ready'){spotifyService.devicesAt=0;void spotifyService.sync().catch(()=>{});}});
  handle('spotifyAudioStart',async()=>{await spotifyAudio.start();await spotifyAudio.activate();spotifyService.devicesAt=0;await spotifyService.sync();return spotifyService.command('transfer',spotifyAudio.snapshot().deviceId);},false);
  handle('spotifyAudioStop',async()=>{await spotifyAudio.stop();spotifyService.devicesAt=0;return spotifyService.sync();},false);
  handle('spotifyStatus',()=>spotifyService.snapshot(),false);handle('spotifyConfigure',async value=>{if(value.trim()!==spotifyService.config?.client_id)await spotifyAudio.stop();return spotifyService.configure(value);},false);handle('spotifyConnect',async()=>{await spotifyAudio.stop();const result=await spotifyService.connect();if(streamingAllowed(spotifyService.tokens))void spotifyAudio.start().catch(()=>{});return result;},false);handle('spotifyCancel',()=>spotifyService.cancelConnect(),false);handle('spotifyDisconnect',async()=>{await spotifyAudio.stop();return spotifyService.disconnect();},false);handle('spotifyRefresh',()=>spotifyService.sync({library:true}),false);
  const spotifyCommand=async(action,value)=>{if(action==='play'){await spotifyAudio.start();await spotifyAudio.activate();spotifyService.devicesAt=0;await spotifyService.sync();if(spotifyService.data.selectedDeviceId!==spotifyAudio.snapshot().deviceId)await spotifyService.command('transfer',spotifyAudio.snapshot().deviceId);}const result=await spotifyService.command(action,value);if(!spotifyService.localStateAt)setTimeout(()=>{if(!quitting)void spotifyService.sync().catch(()=>{});},1200).unref();return result;};
  handle('spotifyCommand',spotifyCommand,false);
  handle('spotifyPlaySaved',id=>{const data=require('./dashboard.cjs').validateDashboard(state.dashboard),url=id==='selected'?data.spotify:data.spotifyLinks.find(x=>x.id===id)?.url;if(!url)throw Error('Lien Spotify introuvable.');const match=url.match(/^https:\/\/open\.spotify\.com\/(playlist|album|track|episode)\/([A-Za-z0-9]+)$/);if(!match)throw Error('Lien Spotify invalide.');return spotifyCommand('play','spotify:'+match[1]+':'+match[2]);},false);
  handle('spotifyOpenCurrent',async()=>{const url=spotifyService.snapshot().playback?.item?.url;if(url)await shell.openExternal(url);return true;},false);handle('spotifyHelp',()=>shell.openExternal('https://developer.spotify.com/dashboard'),false);
  handle('spotifyOpen',async()=>{const url=require('./dashboard.cjs').spotifyUrl(state.dashboard.spotify);if(!url)throw Error('Sélectionnez un lien Spotify valide.');await shell.openExternal(url);return true;},false);
  handle('dashboard',async changes=>{const {validateDashboard}=require('./dashboard.cjs');state.dashboard=validateDashboard({...state.dashboard,...changes});await save();return state.dashboard;});
  handle('service',async name=>{const urls={gmail:'https://mail.google.com/',calendar:'https://calendar.google.com/',spotify:'https://open.spotify.com/',youtube:'https://www.youtube.com/',chatgpt:'https://chatgpt.com/',canva:'https://www.canva.com/',crunchyroll:'https://www.crunchyroll.com/'};if(!Object.hasOwn(urls,name))throw Error('Service inconnu');await shell.openExternal(urls[name]);return true;},false);handle('scan',scan,false);handle('scanCancel',()=>{scanController?.abort();return true;},false);
  handle('window:ready',()=>{rendererReady=true;return true;},false);
  handle('window:flushed',ok=>{if(!closePending)return false;if(ok===true)finishQuit();else closePending=false;return true;},false);
  handle('launch',launch);
  handle('update',async(id,changes)=>{const game=item(id);editGame(game,changes);if(Object.hasOwn(changes,'preferredInstallation')){if(!Number.isInteger(changes.preferredInstallation)||!game.installations[changes.preferredInstallation])throw Error('Installation inconnue');game.preferredInstallation=changes.preferredInstallation;processTargets(game);}await save();return snapshot();});
  handle('remove',async id=>{item(id);state.apps=state.apps.filter(a=>a.id!==id);tracker.sessions.delete(id);tracker.pending.delete(id);await save();return snapshot();});
  handle('cover',async id=>{const game=item(id),cover=await covers.get(game,()=>state.settings.autoCovers);if(cover)return cover;const executable=game.installations?.find(i=>i.executable)?.executable;if(executable)try{const icon=await app.getFileIcon(executable,{size:'large'});if(!icon.isEmpty())return {data:icon.toDataURL(),source:'Icône du jeu installé'};}catch{}return null;},false);
  handle('coverRefresh',id=>covers.get(item(id),()=>state.settings.autoCovers,true),false);
  handle('coverChoose',async id=>{const game=item(id),result=await dialog.showOpenDialog(win,{title:'Choisir une pochette',properties:['openFile'],filters:[{name:'Images',extensions:['png','jpg','jpeg','webp']}]});return result.canceled?null:covers.custom(game,result.filePaths[0]);},false);
  handle('displays',()=>displayOptions(screen.getAllDisplays(),screen.getPrimaryDisplay().id),false);
  handle('windowPlacementApply',()=>{applyPlacement(win,startupPlacement(state.settings,screen.getAllDisplays(),screen.getPrimaryDisplay()));return true;},false);
  handle('settings',async changes=>{Object.assign(state.settings,validateWindowSettings(changes));for(const key of ['motion','autoCovers','autoScan'])if(typeof changes[key]==='boolean')state.settings[key]=changes[key];if(['dark','light','system'].includes(changes.theme))state.theme=changes.theme;await save();return snapshot();});
  handle('theme',async theme=>{if(['dark','light','system'].includes(theme))state.theme=theme;await save();return snapshot();});
  handle('addFolder',async()=>{const result=await dialog.showOpenDialog(win,{title:'Choisir une bibliothèque de jeux',properties:['openDirectory']});if(!result.canceled)await enqueue(async()=>{if(!state.libraryFolders.includes(result.filePaths[0]))state.libraryFolders.push(result.filePaths[0]);await save();});return snapshot();},false);
  handle('add',async()=>{const result=await dialog.showOpenDialog(win,{title:'Ajouter un jeu',properties:['openFile'],filters:process.platform==='win32'?[{name:'Jeux',extensions:['exe','lnk']}]:[]});if(result.canceled)return snapshot();return enqueue(async()=>{const target=result.filePaths[0];let executable=target;if(process.platform==='win32'&&target.endsWith('.lnk')){try{executable=shell.readShortcutLink(target).target;}catch{}}
    const name=path.basename(target).replace(/\.(exe|lnk|app|desktop)$/i,'').trim();if(!name)throw Error('Le jeu doit avoir un nom');const game={id:randomUUID(),name,type:'game',source:'gaming',seconds:0,rating:null,notes:'',favorite:false,progress:'backlog',installations:[{launcher:'Manuel',storeId:target,executable,installDir:path.dirname(target),launch:{kind:'file',file:target}}]};if(!state.apps.some(a=>a.installations.some(i=>i.launch.file===target))){processTargets(game);state.apps.push(game);deduplicateGames(state);}await save();return snapshot();});},false);
  handle('relink',async id=>{const game=item(id),result=await dialog.showOpenDialog(win,{title:'Choisir l’exécutable du jeu',properties:['openFile'],filters:process.platform==='win32'?[{name:'Exécutable',extensions:['exe']}]:[]});if(result.canceled)return snapshot();return enqueue(async()=>{const executable=result.filePaths[0],installation=game.installations[game.preferredInstallation||0];Object.assign(installation,{executable,launch:{kind:'file',file:executable}});processTargets(game);await save();return snapshot();});},false);
  updates=new UpdateService({updater:require('electron-updater').autoUpdater,currentVersion:app.getVersion(),isPackaged:app.isPackaged,configured:require('../package.json').orbitUpdates?.configured===true,supported:process.platform!=='linux'||Boolean(process.env.APPIMAGE),beforeInstall:()=>{scanController?.abort();return enqueue(async()=>{tracker.checkpoint(state.apps);await save();});},notify:(kind,version)=>{if(!Notification.isSupported())return;const n=new Notification({title:'Mise à jour d’Orbit',body:`Orbit ${version} ${kind==='available'?'est disponible':'est prêt à être installé'}.`});notifications.add(n);n.on('click',()=>{if(!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();send('updates:open');}});n.on('close',()=>notifications.delete(n));n.show();}});
  handle('updates:status',()=>updates.snapshot(),false);handle('updates:check',()=>updates.check(),false);handle('updates:download',()=>updates.download(),false);handle('updates:install',()=>updates.install(),false);
  handle('windowControl',action=>{if(action==='minimize')win.minimize();else if(action==='maximize'){if(win.isMaximized())win.unmaximize();else win.maximize();}else if(action==='close')win.close();else throw Error('Commande de fenêtre inconnue');return true;},false);
  const osBuild=Number(require('node:os').release().split('.')[2]||0);
  const glassOptions=process.platform==='darwin'?{vibrancy:'under-window',visualEffectState:'active'}:process.platform==='win32'&&osBuild>=22621?{backgroundMaterial:'acrylic'}:{};
  const placement=startupPlacement(state.settings,screen.getAllDisplays(),screen.getPrimaryDisplay());const hiddenForTest=!app.isPackaged&&Boolean(process.env.ORBIT_TEST_USER_DATA);
  win=new BrowserWindow({...glassOptions,frame:false,transparent:true,show:false,...placement.bounds,minWidth:placement.minWidth,minHeight:placement.minHeight,backgroundColor:'#00000000',title:'Orbit',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());updates.on('state',s=>send('updates:state',s));
  win.on('close',event=>{if(!quitting){event.preventDefault();requestQuit();}});
  win.webContents.on('render-process-gone',()=>{rendererReady=false;if(closePending)finishQuit();});
  await win.loadFile(path.join(__dirname,'../ui/index.html'));if(!hiddenForTest){if(placement.maximized)win.maximize();win.show();}for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,()=>send('displays:state',displayOptions(screen.getAllDisplays(),screen.getPrimaryDisplay().id)));if(google.tokens)void google.sync().catch(()=>{});googleTimer=setInterval(()=>{if(google.tokens)void google.sync().catch(()=>{});},300000);googleTimer.unref();if(spotifyService.tokens){void spotifyService.sync({library:true}).catch(()=>{});if(streamingAllowed(spotifyService.tokens))void spotifyAudio.start().catch(()=>{});}spotifyTimer=setInterval(()=>{if(win.isVisible()&&!win.isMinimized()&&spotifyService.tokens)void spotifyService.sync().catch(()=>{});},15000);spotifyTimer.unref();win.on('focus',()=>{if(spotifyService.tokens)void spotifyService.sync().catch(()=>{});});updates.start();void poll();pollTimer=setInterval(()=>void poll(),3000);pollTimer.unref();
  if(state.settings.autoScan&&!process.env.ORBIT_TEST_USER_DATA)setTimeout(()=>scan().catch(()=>{}),1500).unref();
  app.on('activate',()=>win.show());app.on('second-instance',()=>{if(win.isMinimized())win.restore();win.show();win.focus();});
});
app.on('window-all-closed',()=>app.quit());app.on('will-quit',()=>{updates?.dispose();google?.dispose();void spotifyAudio?.dispose();spotifyService?.dispose();clearInterval(spotifyTimer);clearInterval(googleTimer);clearInterval(pollTimer);});
app.on('before-quit',event=>{if(quitting||!state)return;event.preventDefault();requestQuit();});

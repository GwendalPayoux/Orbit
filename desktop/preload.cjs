const { contextBridge, ipcRenderer } = require('electron');
function subscribe(channel, listener) {
  const handler = (_event, value) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}
contextBridge.exposeInMainWorld('orbit', {
  ...Object.fromEntries(['displays','windowPlacementApply','spotifyAudioStart','spotifyAudioStop','spotifyStatus','spotifyConfigure','spotifyConnect','spotifyCancel','spotifyDisconnect','spotifyRefresh','spotifyCommand','spotifyPlaySaved','spotifyOpenCurrent','spotifyHelp','spotifyOpen','googleStatus','googleConfigure','googleConnect','googleCancel','googleSync','googleDisconnect','googleOpen','googleHelp','googlePermissions','windowControl','dashboard','service','library','scan','scanCancel','add','addFolder','update','remove','theme','settings','launch','relink','cover','coverRefresh','coverChoose'].map(channel => [channel, (...args) => ipcRenderer.invoke(channel, ...args)])),
  onDisplays: listener => subscribe('displays:state',listener),
  onSpotify: listener => subscribe('spotify:state',listener),
  onGoogle: listener => subscribe('google:state',listener),
  onLibrary: listener => subscribe('library:state',listener),
  onScanFinished: listener => subscribe('scan:finished',listener),
  ready: () => ipcRenderer.invoke('window:ready'),
  closeReady: ok => ipcRenderer.invoke('window:flushed',ok),
  onBeforeClose: listener => subscribe('window:flush',listener),
  onScanProgress: listener => subscribe('scan:progress',listener),
  onUsage: listener => subscribe('usage:state',listener),
  onUsageError: listener => subscribe('usage:error',listener),
  updateStatus: () => ipcRenderer.invoke('updates:status'),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  downloadUpdate: () => ipcRenderer.invoke('updates:download'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onUpdateStatus: listener => subscribe('updates:state', listener),
  onOpenUpdates: listener => subscribe('updates:open', listener)
});

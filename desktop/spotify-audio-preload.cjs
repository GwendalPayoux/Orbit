const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('orbitAudio',{
  token:()=>ipcRenderer.invoke('spotify-audio:token'),
  report:value=>ipcRenderer.send('spotify-audio:event',value)
});

function displayOptions(displays,primaryId){return displays.map((display,index)=>({id:String(display.id),name:(display.label||'Écran '+(index+1)).slice(0,120),width:display.bounds.width,height:display.bounds.height,primary:display.id===primaryId}));}
function startupPlacement(settings,displays,primary){
  const display=displays.find(d=>String(d.id)===settings.startupDisplayId)||primary;
  const area=display.workArea,width=Math.min(980,area.width),height=Math.min(1120,area.height);
  return {displayId:String(display.id),maximized:settings.startupMaximized!==false,bounds:{x:area.x+Math.round((area.width-width)/2),y:area.y+Math.round((area.height-height)/2),width,height},minWidth:Math.min(430,width),minHeight:Math.min(640,height)};
}
function applyPlacement(window,placement){if(window.isMinimized())window.restore();if(window.isFullScreen())window.setFullScreen(false);if(window.isMaximized())window.unmaximize();window.setBounds(placement.bounds,false);if(placement.maximized)window.maximize();window.show();window.focus();}
function validateWindowSettings(changes){const result={};if(Object.hasOwn(changes,'startupDisplayId')){if(typeof changes.startupDisplayId!=='string'||!/^(-?\d{1,20})?$/.test(changes.startupDisplayId))throw Error('Écran de démarrage invalide.');result.startupDisplayId=changes.startupDisplayId;}if(Object.hasOwn(changes,'startupMaximized')){if(typeof changes.startupMaximized!=='boolean')throw Error('Option de fenêtre invalide.');result.startupMaximized=changes.startupMaximized;}return result;}
module.exports={displayOptions,startupPlacement,applyPlacement,validateWindowSettings};

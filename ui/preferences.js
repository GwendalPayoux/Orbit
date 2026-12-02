window.selectPreference=id=>{
  const tabs=[...document.querySelectorAll('[data-preference]')];if(!tabs.some(tab=>tab.dataset.preference===id))return;
  for(const tab of tabs){const selected=tab.dataset.preference===id;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;document.getElementById(tab.getAttribute('aria-controls')).hidden=!selected;}
};
document.querySelectorAll('[data-preference]').forEach(tab=>{
  tab.onclick=()=>window.selectPreference(tab.dataset.preference);
  tab.onkeydown=event=>{const tabs=[...document.querySelectorAll('[data-preference]')],index=tabs.indexOf(tab);let next;
    if(['ArrowRight','ArrowDown'].includes(event.key))next=(index+1)%tabs.length;
    if(['ArrowLeft','ArrowUp'].includes(event.key))next=(index+tabs.length-1)%tabs.length;
    if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;
    if(next!==undefined){event.preventDefault();window.selectPreference(tabs[next].dataset.preference);tabs[next].focus();}
  };
});

let preferenceDisplays=[],placementSaving=false;
window.renderWindowPreferences=()=>{
  const select=document.getElementById('startup-display'),chosen=state.settings.startupDisplayId||'',available=preferenceDisplays.some(display=>display.id===chosen);
  const options='<option value="">Écran principal</option>'+preferenceDisplays.map(display=>'<option value="'+escape(display.id)+'">'+escape(display.name)+' · '+display.width+' × '+display.height+(display.primary?' · principal':'')+'</option>').join('')+(chosen&&!available?'<option value="'+escape(chosen)+'">Écran enregistré · déconnecté</option>':'');
  if(select.innerHTML!==options)select.innerHTML=options;select.value=chosen;document.getElementById('startup-maximized').checked=state.settings.startupMaximized!==false;
  for(const id of ['startup-display','startup-maximized','startup-apply'])document.getElementById(id).disabled=placementSaving||!window.orbit?.displays;
  document.getElementById('startup-display-status').textContent=!window.orbit?.displays?'Le choix de l’écran est disponible dans l’application de bureau.':chosen&&!available?'Écran déconnecté : Orbit utilisera l’écran principal.':'Ces réglages seront utilisés au prochain lancement.';
};
window.refreshDisplays=async()=>{if(window.orbit?.displays)try{preferenceDisplays=await window.orbit.displays();}catch{}window.renderWindowPreferences();};
async function saveWindowPreference(changes){placementSaving=true;window.renderWindowPreferences();const next=await call('settings',changes);if(next)accept(next);placementSaving=false;window.renderWindowPreferences();}
document.getElementById('startup-display').onchange=event=>void saveWindowPreference({startupDisplayId:event.target.value});
document.getElementById('startup-maximized').onchange=event=>void saveWindowPreference({startupMaximized:event.target.checked});
document.getElementById('startup-apply').onclick=async()=>{if(!placementSaving)await call('windowPlacementApply');};
window.orbit?.onDisplays?.(displays=>{preferenceDisplays=displays;window.renderWindowPreferences();});
void window.refreshDisplays();

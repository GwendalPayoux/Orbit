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

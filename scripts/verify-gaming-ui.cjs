const {chromium}=require('playwright');const {pathToFileURL}=require('node:url');const path=require('node:path');const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    let state=JSON.parse(localStorage.getItem('test-gaming')||'null')||{gamingVersion:1,theme:'dark',settings:{autoCovers:true,motion:true,autoScan:false},libraryFolders:[],running:[],pending:[],apps:[
      {id:'a',name:'Alpha',rating:3,notes:'',progress:'backlog',seconds:120,lastUsed:10,installations:[{launcher:'Steam',installDir:'D:/Games/Alpha'},{launcher:'GOG',installDir:'E:/Alpha'}]},
      {id:'b',name:'Beta',rating:5,notes:'',progress:'completed',seconds:3600,lastUsed:30,favorite:true,installations:[{launcher:'Xbox'}]},
      {id:'c',name:'Gamma',rating:null,notes:'',progress:'backlog',seconds:0,lastUsed:0,installations:[{launcher:'Steam'}]}
    ]};const copy=()=>structuredClone(state);window.testState=copy;window.launchCalls=[];window.usage=null;
    const persist=()=>{localStorage.setItem('test-gaming',JSON.stringify(state));return copy();};
    window.orbit={library:async()=>copy(),update:async(id,changes)=>{Object.assign(state.apps.find(a=>a.id===id),changes);return persist();},
      settings:async changes=>{Object.assign(state.settings,changes);if(changes.theme)state.theme=changes.theme;return persist();},
      cover:async()=>({data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC4kAAAAASUVORK5CYII=',source:'Installation locale'}),
      launch:async id=>{window.launchCalls.push(id);state.apps.find(a=>a.id===id).lastUsed=Date.now();return persist();},
      scan:async()=>({state:copy(),added:0,summary:{volumes:2,warnings:[]}}),onUsage:fn=>{window.usage=fn;},onScanProgress:()=>{},onScanFinished:()=>{}
    };
  });
  await page.goto(pathToFileURL(path.resolve('ui/index.html')).href);await page.locator('#show-library').click();await page.locator('.game-card').first().waitFor();assert.equal(await page.locator('.game-card').count(),3);
  assert.equal(await page.locator('.game-title').first().textContent(),'Beta');await page.locator('#sort').selectOption('az');assert.equal(await page.locator('.game-title').first().textContent(),'Alpha');await page.locator('#sort').selectOption('rating');assert.equal(await page.locator('.game-title').first().textContent(),'Beta');
  await page.locator('.platform-picker summary').click();await page.locator('[data-source="Steam"]').click();await page.locator('.platform-picker summary').click();assert.equal(await page.locator('.game-card').count(),2);await page.locator('[data-filter="all"]').click();
  await page.locator('#search').fill('Alpha');assert.equal(await page.locator('.game-card').count(),1);await page.locator('[data-open="a"]:visible').first().click();
  await page.locator('[data-rate="4"]').focus();await page.evaluate(()=>window.usage({running:[],pending:[],apps:[]}));assert.equal(await page.evaluate(()=>document.activeElement?.dataset.rate),'4');await page.locator('[data-rate="5"]').click();await page.locator('#game-progress').selectOption('playing');await page.locator('#game-notes').fill('Reprendre la quête au château. <script>aucune exécution</script>');
  await page.waitForFunction(()=>document.querySelector('#save-state').textContent==='Enregistré');assert.equal(await page.evaluate(()=>window.testState().apps[0].rating),5);assert.match(await page.evaluate(()=>window.testState().apps[0].notes),/château/);
  await page.locator('#preferred-installation').selectOption('1');await page.locator('#detail-favorite').click();await page.locator('#close-game').click();await page.locator('#search').fill('');
  await page.locator('#collection-filter').selectOption('favorites');assert.equal(await page.locator('.game-card').count(),2);await page.locator('#collection-filter').selectOption('completed');assert.equal(await page.locator('.game-title').textContent(),'Beta');
  await page.locator('[data-filter="all"]').click();await page.locator('[data-open="a"]:visible').first().click();await page.locator('#detail-play').click();assert.deepEqual(await page.evaluate(()=>window.launchCalls),['a']);await page.locator('#close-game').click();
  await page.locator('#open-settings').click();await page.locator('#motion').uncheck();await page.locator('#theme').selectOption('light');assert.equal(await page.locator('body.light.reduce-motion').count(),1);await page.locator('#close-settings').click();
  await page.reload();await page.locator('#show-library').click();await page.locator('.game-card').first().waitFor();await page.locator('[data-open="a"]:visible').first().click();assert.match(await page.locator('#game-notes').inputValue(),/château/);await page.locator('#close-game').click();
  await page.evaluate(()=>window.usage({running:['a'],pending:[],apps:[{id:'a',seconds:180,lastUsed:Date.now()}]}));assert.equal(await page.locator('[data-usage="a"]').textContent(),'En cours de jeu');assert.equal(await page.locator('[data-play="a"]').first().isDisabled(),true);
  await page.locator('#list-view').click();assert.equal(await page.locator('#games.list').count(),1);assert.deepEqual(errors,[]);
  console.log('Gaming UI verified: sorting, stores, search, ratings, autosaved notes, favorites, progress, launch, preferences, persistence and usage.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

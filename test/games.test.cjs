const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {parseVdf,xmlAttributes,steamGames,epicGames,xboxGame,registryGames,mergeGames,migrateGaming,reconcileInstalled,editGame,allowedLaunch,safeJoin}=require('../desktop/games.cjs');
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'orbit-games-'));t.after(async()=>{assert.equal(path.dirname(root),path.resolve(os.tmpdir()));await fs.rm(root,{recursive:true,force:true});});return root;}
async function file(name,content='fixture'){await fs.mkdir(path.dirname(name),{recursive:true});await fs.writeFile(name,content);}
test('VDF parses escaped paths, nested libraries and comments without prototypes',()=>{
  const data=parseVdf('// Library file\n"libraryfolders" { "1" { "path" "D:\\\\Games\\\\Steam" } "__proto__" "value" }');assert.equal(data.libraryfolders['1'].path,'D:\\Games\\Steam');assert.equal(Object.getPrototypeOf(data.libraryfolders),null);
  assert.throws(()=>parseVdf('"a"'),/manquante/);
});
test('Steam follows a library on another disk and excludes missing/unfinished games and tools',async t=>{
  const root=await fixture(t),steam=path.join(root,'steam'),second=path.join(root,'another-disk/SteamLibrary');
  await file(path.join(steam,'steamapps/libraryfolders.vdf'),JSON.stringify('libraryfolders')+' { "1" { "path" '+JSON.stringify(second)+' } }');
  await file(path.join(second,'steamapps/common/Hollow/game.exe'));
  const manifest=(id,name,dir,flags=4)=>`"AppState" { "appid" "${id}" "name" "${name}" "installdir" "${dir}" "StateFlags" "${flags}" }`;
  await file(path.join(second,'steamapps/appmanifest_367520.acf'),manifest('367520','Hollow Knight','Hollow'));
  await file(path.join(second,'steamapps/appmanifest_2.acf'),manifest('2','Missing','missing'));
  await file(path.join(second,'steamapps/appmanifest_3.acf'),manifest('3','Downloading','Hollow',2));
  await file(path.join(second,'steamapps/appmanifest_4.acf'),manifest('4','Steamworks Common Redistributables','Hollow'));
  await file(path.join(steam,'userdata/123/config/localconfig.vdf'),'"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { "367520" { "LastPlayed" "1700000000" "Playtime" "120" } } } } } }');
  const games=await steamGames([steam]);assert.equal(games.length,1);assert.equal(games[0].name,'Hollow Knight');assert.equal(games[0].installations[0].launch.uri,'steam://rungameid/367520');
  assert.equal(games[0].lastUsed,1700000000000);assert.equal(games[0].seconds,7200);
});
test('Epic requires an installed executable and builds a launcher URI, never arbitrary arguments',async t=>{
  const root=await fixture(t),install=path.join(root,'EpicGame'),manifests=path.join(root,'Manifests');await file(path.join(install,'Game.exe'));
  const item={DisplayName:'My Game',AppName:'game-id',CatalogNamespace:'namespace',CatalogItemId:'catalog',InstallLocation:install,LaunchExecutable:'Game.exe'};
  await file(path.join(manifests,'game.item'),JSON.stringify(item));await file(path.join(manifests,'dlc.item'),JSON.stringify({...item,AppName:'dlc',AppCategories:['dlc']}));await file(path.join(manifests,'escape.item'),JSON.stringify({...item,AppName:'bad',LaunchExecutable:'../outside.exe'}));
  const games=await epicGames([manifests]);assert.equal(games.length,1);assert.ok(allowedLaunch(games[0].installations[0].launch));assert.match(games[0].installations[0].launch.uri,/namespace:catalog:game-id/);
});
test('Xbox skips commented and developer executables, supports apostrophes and package activation',async t=>{
  const root=await fixture(t);await file(path.join(root,'Game.exe'));
  const config=path.join(root,'MicrosoftGame.config');await file(config,'<Game><!-- <Executable Name="wrong.exe" Id="Wrong"/> --><Identity Name="Test.Title"/><ExecutableList><Executable Name="dev.exe" IsDevOnly="true"/><Executable Name="Game.exe" Id="Game"/></ExecutableList><ShellVisuals DefaultDisplayName="Assassin\'s World &amp; Sky"/></Game>');
  const game=await xboxGame(config,'Test.Title_abc');assert.equal(game.name,"Assassin's World & Sky");assert.equal(game.installations[0].launch.aumid,'Test.Title_abc!Game');assert.ok(allowedLaunch(game.installations[0].launch));
  assert.equal(xmlAttributes('<!-- <Identity Name="Wrong"/> --><Identity Name="Right"/>','Identity')[0].Name,'Right');
});
test('EA/Origin, Ubisoft and Battle.net read installed folders and retain a specific Ubisoft launch',async t=>{
  const root=await fixture(t);const records=[];for(const [name,publisher]of [['EA Game','Electronic Arts'],['Blizzard Game','Blizzard Entertainment'],['Ubisoft Game','Ubisoft']]){const folder=path.join(root,name);await file(path.join(folder,'Game.exe'));records.push({DisplayName:name,Publisher:publisher,InstallLocation:folder,PSChildName:name});}
  const games=await registryGames(records,[{InstallDir:records[2].InstallLocation,PSChildName:'123'}]);assert.equal(games.length,3);assert.deepEqual(new Set(games.map(g=>g.launcher)),new Set(['EA / Origin','Battle.net','Ubisoft Connect']));assert.equal(games.find(g=>g.launcher==='Ubisoft Connect').installations[0].launch.uri,'uplay://launch/123/0');
});
test('migration keeps the old inventory and personal data; rescan merges stores without losing notes',()=>{
  const s={apps:[{id:'game',name:'Hollow Knight',type:'game',target:'/game',seconds:120,notes:'My quest',favorite:true},{id:'editor',name:'Editor',type:'software'}]};migrateGaming(s);assert.equal(s.apps.length,1);assert.equal(s.legacy.apps.length,2);
  const found={name:'Hollow Knight',type:'game',installations:[{launcher:'Steam',storeId:'367520',installDir:'/games/hollow',launch:{kind:'uri',uri:'steam://rungameid/367520'}}]};mergeGames(s,[found],()=> 'unused');mergeGames(s,[{...found,installations:[{launcher:'GOG',storeId:'hollow',launch:{kind:'file',file:'/games/hollow'}}]}],()=> 'unused');assert.equal(s.apps.length,1);assert.equal(s.apps[0].installations.length,3);assert.equal(s.apps[0].notes,'My quest');assert.equal(s.apps[0].seconds,120);assert.equal(s.apps[0].preferredInstallation,1);
});
test('ratings and notes validate input; launch allowlist excludes unrelated protocols and traversal',()=>{
  const a={};editGame(a,{rating:5,notes:'Remember this quest',progress:'playing',favorite:true});assert.equal(a.rating,5);assert.throws(()=>editGame(a,{rating:6}));assert.throws(()=>editGame(a,{notes:'x'.repeat(20001)}));assert.throws(()=>editGame(a,{progress:'injected'}));
  assert.equal(allowedLaunch({kind:'uri',uri:'https://example.test/'}),false);assert.equal(allowedLaunch({kind:'uri',uri:'steam://uninstall/123'}),false);assert.equal(allowedLaunch({kind:'uri',uri:'steam://rungameid/123'}),true);assert.equal(safeJoin('/games','../private'),null);
});
test('uninstalled games disappear from installed collection while their notes survive reinstall',async t=>{
  const root=await fixture(t);const installation={launcher:'Steam',storeId:'1',installDir:root,launch:{kind:'uri',uri:'steam://rungameid/1'}};const state={apps:[{id:'a',name:'My Game',notes:'Keep me',installations:[installation]}]};
  await reconcileInstalled(state,[]);assert.equal(state.apps[0].installed,false);assert.equal(state.apps[0].notes,'Keep me');mergeGames(state,[{name:'My Game',installations:[installation]}],()=> 'new');await reconcileInstalled(state,[{installations:[installation]}]);assert.equal(state.apps[0].installed,true);assert.equal(state.apps[0].notes,'Keep me');
});

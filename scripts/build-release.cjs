const {spawnSync}=require('node:child_process');
function releaseEnvironment(input){
  const env={...input};
  for(const key of ['CSC_LINK','CSC_KEY_PASSWORD','WIN_CSC_LINK','WIN_CSC_KEY_PASSWORD','APPLE_ID','APPLE_APP_SPECIFIC_PASSWORD','APPLE_TEAM_ID'])if(!env[key]?.trim())delete env[key];
  return env;
}
function releaseArchitecture(value){if(!value)return [];if(value!=='arm64')throw Error('Unsupported release architecture');return ['--arm64'];}
if(require.main===module){
  // Never publish an audio runtime without the production DRM signature.
  if(process.platform!=='linux')process.env.ORBIT_REQUIRE_VMP='1';
  const result=spawnSync(process.execPath,[require.resolve('electron-builder/cli.js'),'--config','electron-builder.config.cjs','--publish','always',...releaseArchitecture(process.env.ORBIT_RELEASE_ARCH)],{stdio:'inherit',env:releaseEnvironment(process.env)});
  if(result.error){console.error(result.error.message);process.exitCode=1;}else process.exitCode=result.status??1;
}
module.exports={releaseEnvironment,releaseArchitecture};

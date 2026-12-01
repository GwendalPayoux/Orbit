const {spawnSync}=require('node:child_process');
function signingStage(platform,stage){return platform==='darwin'&&stage==='afterPack'||platform==='win32'&&stage==='afterSign';}
function sign(context,stage){
  if(!signingStage(context.electronPlatformName,stage))return;
  if(process.env.ORBIT_REQUIRE_VMP!=='1'){console.warn('DRM: development build; production Widevine signature is not requested.');return;}
  const python=process.env.ORBIT_EVS_PYTHON||'python';
  for(const action of ['sign-pkg','verify-pkg']){
    const result=spawnSync(python,['-m','castlabs_evs.vmp','--no-ask',action,context.appOutDir],{stdio:'inherit',env:{...process.env,EVS_NO_ASK:'1'}});
    if(result.error||result.status!==0)throw Error('Signature DRM Castlabs EVS impossible. Configurez le compte EVS avant de publier cette version audio.');
  }
}
module.exports={signingStage,afterPack:context=>sign(context,'afterPack'),afterSign:context=>sign(context,'afterSign')};

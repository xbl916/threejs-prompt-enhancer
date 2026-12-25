'use strict';
module.exports=function render({d,emit}){
  const {renderer,scene,composer}=d;
  const lights=[],passes=[],targets=[];
  scene.traverse(o=>{
    if(!o.isLight)return;
    lights.push({name:o.name,type:o.type,intensity:o.intensity,shadow:o.castShadow});
    if(o.castShadow&&!renderer?.shadowMap?.enabled)emit('WARN','render.shadowDisabled',o.name||o.type);
    const c=o.shadow?.camera;
    if(o.castShadow&&c&&c.far<=c.near)emit('FAIL','render.shadowRange',o.type);
  });
  for(const [i,p] of (composer?.passes||[]).entries())passes.push({i,name:p.name||p.constructor.name,enabled:p.enabled!==false,swap:p.needsSwap});
  if(!renderer?.render)emit('UNKNOWN','render.noRenderer','scene');
  else if(!composer?.render)return {lights,passes,targets,composer:'not exposed',exposure:renderer.toneMappingExposure};
  else{
    // Observe actual draw calls, including targets closed over by custom passes.
    const original=renderer.render,old=renderer.getRenderTarget();
    renderer.render=function(s,...rest){
      const rt=this.getRenderTarget(),m=s.overrideMaterial;
      if(s===scene&&rt){
        const z=m?.isMeshDepthMaterial||/vViewZ|gl_FragCoord\.z|packDepthToRGBA|viewDepth/i.test(m?.fragmentShader||'');
        const row={width:rt.width,height:rt.height,depth:rt.depthBuffer,override:m?.type||null,depthShader:!!z};
        targets.push(row);
        if(z&&rt.depthBuffer===false&&!rt.depthTexture)emit('FAIL','render.depthPrepassNoDepth','scene',row);
        else if(!rt.depthBuffer)emit('WARN','render.sceneNoDepth','scene',row);
      }
      return original.call(this,s,...rest);
    };
    try{composer.render(0)}finally{renderer.render=original;renderer.setRenderTarget(old)}
    if(!targets.length)emit('UNKNOWN','render.noSceneTargets','scene');
  }
  return {lights,passes,targets,exposure:renderer?.toneMappingExposure};
};

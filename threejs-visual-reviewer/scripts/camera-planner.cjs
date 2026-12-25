'use strict';
module.exports=function cameras({d,config,profile,resolve,box,emit}){
  const c=d.camera,o=resolve(config.focus||(profile==='train'?'train':''));
  if(!config.focus&&profile!=='train')return [];
  if(!o||!c?.isPerspectiveCamera){emit('UNKNOWN','camera.needFocus','scene');return []}
  const {min,max}=box(o);
  const target=min.map((v,i)=>(v+max[i])/2);
  const radius=Math.hypot(...max.map((v,i)=>v-min[i]))/2;
  const fov=c.getEffectiveFOV?.()??c.fov,half=fov*Math.PI/360;
  const dist=1.08*radius/Math.sin(Math.min(half,Math.atan(Math.tan(half)*c.aspect)));
  if(!(dist>0&&Number.isFinite(dist))||dist-radius<c.near||dist+radius>c.far){
    emit('UNKNOWN','camera.clipping',o.name,{dist,radius});return [];
  }
  return [[1,.38,1],[0,0,1],[1,0,0],[-1,.35,-1],[0,1,.05],[.3,-.25,1]].map((v,i)=>({
    id:['overview','sideZ','sideX','rear','top','low'][i],
    pos:v.map((n,j)=>target[j]+n*dist/Math.hypot(...v)),tgt:target,fov,aspect:c.aspect
  }));
};

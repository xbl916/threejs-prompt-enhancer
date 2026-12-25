'use strict';
module.exports=function material({meshes,emit}){
  const textures=new Set(),mats=new Set(),checked=new Set();
  for(const {o,id} of meshes){
    const g=o.geometry;
    for(const m of [].concat(o.material||[])){
      if(!m||!g)continue;
      mats.add(m);
      if(m.transparent&&m.depthWrite&&m.opacity<1)emit('WARN','material.transparentDepthWrite',id);
      if(m.opacity<1&&!m.transparent&&!m.alphaTest&&!m.alphaHash)emit('WARN','material.opaqueOpacity',id);
      for(const key of ['map','normalMap','alphaMap','roughnessMap','metalnessMap','aoMap','emissiveMap']){
        const t=m[key];if(!t)continue;
        textures.add(t);
        const attr=t.channel?'uv'+t.channel:'uv',uv=g.attributes[attr];
        if(!uv){emit('WARN','material.missingUV',id,{key,attr});continue}
        if(!t.isRenderTargetTexture&&(!t.image||t.image.width===0))emit('WARN','material.emptyTexture',id,{key});
        if(checked.has(uv))continue;
        checked.add(uv);
        let lo=Infinity,hi=-Infinity;
        for(let i=0;i<uv.count;i++){lo=Math.min(lo,uv.getX(i),uv.getY(i));hi=Math.max(hi,uv.getX(i),uv.getY(i))}
        if(!Number.isFinite(lo+hi)||uv.count!==g.attributes.position?.count)emit('FAIL','material.invalidUV',id,{attr});
        else if(lo===hi)emit('WARN','material.constantUV',id,{attr});
        else if((lo<0||hi>1)&&t.wrapS===1001&&t.wrapT===1001)emit('WARN','material.clampUV',id,{lo,hi});
      }
    }
  }
  return {materials:mats.size,textures:textures.size};
};

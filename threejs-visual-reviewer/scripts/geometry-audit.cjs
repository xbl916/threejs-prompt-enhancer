'use strict';
// Executed by Playwright in the inspected page. Only read CPU geometry.
module.exports=function geometry({meshes,emit}){
  const done=new Set();
  function inspectPath(shape,id,segments){
    if(!shape?.extractPoints)return;
    const {shape:outer,holes}=shape.extractPoints(segments);
    const clean=p=>p.filter((a,i)=>!a.equals(p[(i+1)%p.length]));
    const rings=[outer,...holes].map(clean);
    const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    function inside(p,r){
      let odd=false;
      for(let i=0,j=r.length-1;i<r.length;j=i++){
        const a=r[i],b=r[j];
        if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)odd=!odd;
      }
      return odd;
    }
    function crosses(r,s){
      for(let i=0;i<r.length;i++)for(let j=r===s?i+2:0;j<s.length;j++){
        const a=r[i],b=r[(i+1)%r.length],c=s[j],d=s[(j+1)%s.length];
        if(orient(a,b,c)*orient(a,b,d)<-1e-18&&orient(c,d,a)*orient(c,d,b)<-1e-18)return true;
      }
      return false;
    }
    if(rings.reduce((sum,r)=>sum+r.length,0)>3000)return emit('UNKNOWN','geometry.pathLimit',id);
    rings.forEach((r,i)=>{
      if(r.length<3||crosses(r,r))emit('FAIL','geometry.invalidRing',id,{ring:i});
      if(!i)return;
      if(crosses(r,rings[0]))emit('FAIL','geometry.holeCrossesWall',id,{ring:i});
      else if(!inside(r[0],rings[0]))emit('WARN','geometry.checkBoundary',id,{ring:i});
      for(let j=1;j<i;j++){
        const s=rings[j];
        if(crosses(s,r)||inside(s[0],r)||inside(r[0],s))
          emit('FAIL','geometry.holesOverlap',id,{rings:[j,i]});
      }
    });
  }
  let triangles=0,degenerate=0;
  for(const {o,id} of meshes){
    const g=o.geometry;
    if(!g||done.has(g))continue;
    done.add(g);
    const a=g.attributes.position,n=g.attributes.normal;
    if(!a||!a.count){emit('UNKNOWN','geometry.noPositions',id);continue}
    let invalid=0,normal=0,flat=0,badIndex=0;
    for(let i=0;i<a.count;i++){
      if(!Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)))invalid++;
      if(n){const len=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));if(!Number.isFinite(len)||Math.abs(len-1)>.02)normal++}
    }
    if(invalid)emit('FAIL','geometry.nonfinite',id,{invalid});
    if(normal)emit('WARN','geometry.normals',id,{normal});
    const index=i=>g.index?g.index.getX(i):i;
    const count=g.index?.count??a.count;
    if(o.isPoints||o.isLine||o.isSprite){
      for(let i=0;i<count;i++)if(!Number.isInteger(index(i))||index(i)<0||index(i)>=a.count)badIndex++;
      if(badIndex)emit('FAIL','geometry.index',id,{badIndex});
      continue;
    }
    for(let i=0;i+2<count;i+=3){
      const p=index(i),q=index(i+1),r=index(i+2);
      if(Math.min(p,q,r)<0||Math.max(p,q,r)>=a.count){badIndex++;continue}
      const x=a.getX(q)-a.getX(p),y=a.getY(q)-a.getY(p),z=a.getZ(q)-a.getZ(p);
      const u=a.getX(r)-a.getX(p),v=a.getY(r)-a.getY(p),w=a.getZ(r)-a.getZ(p);
      if((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2<=1e-24)flat++;
      triangles++;
    }
    if(badIndex)emit('FAIL','geometry.index',id,{badIndex});
    if(flat){degenerate+=flat;emit('WARN','geometry.zeroArea',id,{flat})}
    const p=g.parameters;
    if(p?.shapes)for(const shape of [].concat(p.shapes))inspectPath(shape,id,p.options?.curveSegments??p.curveSegments??12);
  }
  return {unique:done.size,triangles,degenerate};
};

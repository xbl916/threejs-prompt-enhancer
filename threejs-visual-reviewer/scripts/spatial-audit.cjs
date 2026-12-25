'use strict';
module.exports=function spatial(ctx){
  const {meshes,emit,resolve,box,profile,config}=ctx;
  const results=[];
  // Sample along a horizontal ray at several lanes and heights in world units.
  for(const rule of config.clearances||[]){
    const o=resolve(rule.object),T=ctx.d.THREE||window.THREE;
    if(!o||!T?.Raycaster){emit('UNKNOWN','space.noRayAdapter',rule.object);continue}
    const {axis,from,to,lanes,height,step,floor}=rule;
    const dir=new T.Vector3();dir[axis]=Math.sign(to-from);
    const ray=new T.Raycaster(new T.Vector3(),dir,0,Math.abs(to-from));
    const surfaces=[];
    o.traverse(m=>{if(m.isMesh&&m.matrixWorld.elements.every(Number.isFinite))surfaces.push(m)});
    if(!surfaces.length){emit('UNKNOWN','space.noSurfaces',rule.object);continue}
    for(const lane of lanes){
      ray.ray.origin[axis]=from;
      ray.ray.origin[axis==='x'?'z':'x']=lane;
      let blocker=null;
      for(let i=0;i<Math.ceil(height/step);i++){
        ray.ray.origin.y=floor+(i+.5)*height/Math.ceil(height/step);
        const hit=ray.intersectObjects(surfaces,false).find(h=>Number.isFinite(h.distance));
        if(hit){blocker={id:ctx.meshes.find(m=>m.o===hit.object)?.id,y:hit.point.y};break}
      }
      emit(blocker?'FAIL':'PASS','space.clearanceRay',rule.object,{lane,blocker});
    }
  }
  for(const rule of config.contacts||[]){
    const a=resolve(rule.object),b=resolve(rule.support);
    if(!a||!b){emit('UNKNOWN','space.missingSupport',rule.object,rule);continue}
    const x=box(a),y=box(b),gap=x.min[1]-y.max[1],tol=rule.tolerance;
    const overlap=[0,2].every(i=>x.min[i]<=y.max[i]&&x.max[i]>=y.min[i]);
    const status=!overlap||gap>tol?'FAIL':gap< -tol?'WARN':'PASS';
    emit(status,'space.supportBounds',rule.object,{support:rule.support,gap,overlap,tol});
  }
  for(const rule of config.dimensions||[]){
    const o=resolve(rule.object);
    if(!o){emit('UNKNOWN','space.missingObject',rule.object);continue}
    const b=box(o),i='xyz'.indexOf(rule.axis),size=b.max[i]-b.min[i];
    emit(size<rule.min||size>rule.max?'FAIL':'PASS','space.extent',rule.object,{...rule,size});
  }
  if(profile!=='train')return {scope:'declared world AABB constraints'};
  // Legacy, straight X track, Y up, centre z=0. Measure vertices, not nominal radii.
  const points=o=>{
    const a=o.geometry.attributes.position,p=o.position.clone(),v=[];
    for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);v.push([p.x,p.y,p.z])}
    return v;
  };
  const rails=meshes.filter(m=>m.chain.includes('track')&&m.o.geometry.type==='ExtrudeGeometry').map(m=>points(m.o));
  const wheels=meshes.filter(m=>m.chain.includes('bogie')&&m.o.geometry.type==='LatheGeometry');
  if(rails.length!==2||wheels.length!==8)emit('UNKNOWN','train.selection','train',{rails:rails.length,wheels:wheels.length});
  for(const {o,id} of wheels){
    const vertices=points(o),sign=Math.sign(vertices[0][2]);
    const rail=rails.find(r=>Math.sign(r[0][2])===sign);
    if(!rail){emit('UNKNOWN','train.noRail',id);continue}
    const top=Math.max(...rail.map(p=>p[1])),byZ=new Map();
    for(const [,y,z] of vertices){
      const key=+Math.abs(z).toFixed(6);
      byZ.set(key,Math.min(y,byZ.get(key)??Infinity));
    }
    const profilePts=[...byZ].sort((a,b)=>a[0]-b[0]);
    const bottom=Math.min(...byZ.values()),row={id,bottom,top};
    results.push(row);
    if(bottom>top+1e-4){emit('FAIL','train.wheelSuspended',id,{gap:bottom-top});continue}
    const centre=Math.abs(rail.find(p=>p[1]===top)[2]);
    // Slice the real triangles, never interpolate through the hollow hub.
    const idx=o.geometry.index;
    let tread=Infinity;
    for(let i=0;i<(idx?.count??vertices.length);i+=3){
      for(let k=0;k<3;k++){
        const a=vertices[idx?idx.getX(i+k):i+k],b=vertices[idx?idx.getX(i+(k+1)%3):i+(k+1)%3];
        if(!a||!b||a[2]===b[2])continue;
        const u=(centre*sign-a[2])/(b[2]-a[2]);
        if(u>=0&&u<=1)tread=Math.min(tread,a[1]+u*(b[1]-a[1]));
      }
    }
    if(!Number.isFinite(tread)){emit('FAIL','train.missedRail',id);continue}
    row.gap=tread-top;
    emit(Math.abs(row.gap)>1e-4?'FAIL':'PASS','train.treadAtCrown',id,{gap:row.gap});
    // Minimum same-height horizontal separation on piecewise linear sections.
    const r=rail.map(([,y,z])=>[Math.abs(z),y]);
    let clearance=Infinity;
    for(let k=1;k<profilePts.length&&profilePts[k][0]<centre;k++){
      const [z0,y0]=profilePts[k-1],[z1,y1]=profilePts[k];
      if(y1-y0<1e-7||y0>=top||y1>top+1e-4)continue;
      for(const [z,y] of r)if(y>=y0-1e-7&&y<=y1+1e-7)clearance=Math.min(clearance,z-z0-(z1-z0)*(y-y0)/(y1-y0));
    }
    if(Number.isFinite(clearance)){
      row.sampledSideGap=clearance;
      if(clearance<0)emit('WARN','train.profileOverlap',id,{clearance});
    }else emit('UNKNOWN','train.noFlangeSample',id);
  }
  return {wheels:results};
};

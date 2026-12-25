'use strict';
module.exports=async function motion(ctx){
  const {d,config,emit,box,resolve,profile}=ctx;
  const samples=[];
  const overlap=(a,b)=>a.min.every((v,i)=>Math.min(a.max[i],b.max[i])-Math.max(v,b.min[i])>1e-6);
  if(config.motion){
    const {times,pairs}=config.motion;
    if(typeof d.seek!=='function')emit('UNKNOWN','motion.noSeek','scene');
    else for(const t of times){
      await d.seek(t);
      d.scene.updateMatrixWorld(true);
      for(const [x,y] of pairs){
        const a=resolve(x),b=resolve(y);
        if(!a||!b){emit('UNKNOWN','motion.unresolved',x,{y,t});continue}
        const first=box(a),second=box(b),hit=overlap(first,second);
        samples.push({t,x,y,first,second,hit});
        if(hit)emit('WARN','motion.possibleCollision',x,{y,t});
      }
    }
  }
  if(profile==='train'){
    const app=window.APP,doors=app?.doors||[],body=d.scene.getObjectByName('body');
    if(!doors.length||!body||!window.THREE?.Raycaster){
      emit('UNKNOWN','train.noDoorAdapter','train');return samples;
    }
    const T=window.THREE;
    // Cast through the centre of the side opening, only test fixed body and leaf.
    for(const door of doors){
      const leaf=door.leaf,start=leaf.position.x;
      try{
        leaf.position.x=door.baseX;
        const b=box(leaf),cx=(b.min[0]+b.max[0])/2,sign=Math.sign(b.min[2]+b.max[2]);
        const ray=new T.Raycaster(new T.Vector3(cx,0,sign*(Math.max(Math.abs(b.min[2]),Math.abs(b.max[2]))+.1)),new T.Vector3(0,0,-sign),0,.5);
        for(let i=0;i<=8;i++){
          leaf.position.x=door.baseX+door.openDX*i/8;
          const bounds=box(leaf);
          samples.push({door:leaf.name,fraction:i/8,bounds});
        }
        d.scene.updateMatrixWorld(true);
        const surfaces=[];
        for(const group of [body,leaf])group.traverse(m=>{
          if(m.isMesh&&m.matrixWorld.elements.every(Number.isFinite))surfaces.push(m);
        });
        const step=.005,hitBands=[];let run=0,longest=0,low=0,high=0;
        for(let h=b.min[1]-.1;h<=b.max[1]+.1;h+=step){
          ray.ray.origin.y=h;
          const hit=ray.intersectObjects(surfaces,false).find(h=>Number.isFinite(h.distance));
          if(hit){
            const id=ctx.meshes.find(m=>m.o===hit.object)?.id;
            const band=hitBands.at(-1);
            if(band&&band.id===id&&h-band.high<step*1.1)band.high=h;
            else hitBands.push({id,low:h,high:h});
            run=0;
          }
          else if(++run>longest){longest=run;low=h-(run-1)*step;high=h}
        }
        // Report the conservative raw run as well as the span without isolated
        // one-sample edge hits. Never let the latter alone certify a pass.
        let cursor=b.min[1]-.1,filtered=0;
        for(const band of hitBands)if(band.high>band.low){
          filtered=Math.max(filtered,band.low-cursor);cursor=band.high;
        }
        filtered=Math.max(filtered,b.max[1]+.1-cursor);
        const height=longest*step;
        for(const hit of hitBands){
          if(hit.low>b.min[1]+.1&&hit.high<b.max[1]-.1){
            emit(hit.low===hit.high?'WARN':'FAIL','train.doorObstruction',leaf.name,hit);
          }
        }
        const status=filtered+step<config.minDoorHeight?'FAIL':height-step<config.minDoorHeight?'WARN':'PASS';
        emit(status,'train.doorClearance',leaf.name,{rawHeight:height,filteredHeight:filtered,low,high,step,hitBands,minimum:config.minDoorHeight});
      }finally{leaf.position.x=start;leaf.updateWorldMatrix(true,true)}
    }
  }
  if(config.motion&&!samples.length)emit('UNKNOWN','motion.noSamples','scene');
  return samples;
};

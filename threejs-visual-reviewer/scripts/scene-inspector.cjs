#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {parseArgs}=require('node:util'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const modules={geometry:require('./geometry-audit.cjs'),materials:require('./material-audit.cjs'),
  spatial:require('./spatial-audit.cjs'),render:require('./render-audit.cjs'),
  views:require('./camera-planner.cjs'),motion:require('./motion-audit.cjs')};
function validate(c){
  const str=x=>typeof x==='string'&&x.length>0;
  assert(c&&typeof c==='object'&&!Array.isArray(c));
  for(const k in c)assert(['focus','contacts','dimensions','minDoorHeight','motion','clearances'].includes(k),'unknown option '+k);
  if(c.focus!==undefined)assert(str(c.focus));
  if(c.minDoorHeight!==undefined)assert(Number.isFinite(c.minDoorHeight)&&c.minDoorHeight>0);
  for(const r of c.contacts??[])assert(str(r.object)&&str(r.support)&&Number.isFinite(r.tolerance)&&r.tolerance>=0);
  for(const r of c.dimensions??[])assert(str(r.object)&&['x','y','z'].includes(r.axis)&&Number.isFinite(r.min)&&Number.isFinite(r.max)&&r.max>=r.min);
  for(const r of c.clearances??[]){
    assert(str(r.object)&&['x','z'].includes(r.axis));
    for(const key of ['from','to','floor','height','step'])assert(Number.isFinite(r[key]));
    assert(r.to!==r.from&&r.height>0&&r.step>0&&r.step<=r.height&&r.height/r.step<=5000);
    assert(Array.isArray(r.lanes)&&r.lanes.length&&r.lanes.every(Number.isFinite));
  }
  if(c.motion){
    const {times,pairs}=c.motion;
    assert(Array.isArray(times)&&times.length&&times.every(t=>Number.isFinite(t)&&t>=0));
    assert(Array.isArray(pairs)&&pairs.length&&pairs.every(p=>Array.isArray(p)&&p.length===2&&p.every(str)));
  }
}
function init({profile,config}){
  const d=window.__THREE_AUDIT__||window.APP?._debug||window.__TERMINUS_DEBUG__;
  const findings=[],meshes=[],ids=new Map();
  const emit=(status,code,object,details={})=>findings.push({status,code,object,details});
  d.scene.updateMatrixWorld(true);
  d.scene.traverse(o=>{
    for(const key of new Set([o.userData?.audit?.id,o.name].filter(Boolean)))ids.set(key,ids.has(key)?null:o);
    if(!o.isMesh&&!o.isLine&&!o.isPoints&&!o.isSprite)return;
    const chain=[];let n=o,visible=true;
    while(n&&n!==d.scene){chain.unshift(n.name||n.type);visible=visible&&n.visible;n=n.parent}
    const id=chain.join('/')+'#'+meshes.length;
    meshes.push({o,id,chain,visible});
    if(!o.matrixWorld.elements.every(Number.isFinite))emit('FAIL','geometry.invalidTransform',id,{translation:o.position.toArray().map(String)});
    if(o.isInstancedMesh){
      const a=o.instanceMatrix.array;
      for(let i=0;i<o.count*16;i++)if(!Number.isFinite(a[i])){emit('FAIL','geometry.invalidInstance',id,{instance:Math.floor(i/16)});break}
    }
    if(o.isSkinnedMesh||o.morphTargetInfluences?.length)emit('UNKNOWN','geometry.deformed',id);
  });
  const resolve=k=>ids.get(k);
  function box(o){
    o.updateWorldMatrix(true,true);
    const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
    o.traverse(m=>{
      if(!(m.isMesh||m.isPoints||m.isLine||m.isSprite)||!m.geometry?.attributes.position||!m.matrixWorld.elements.every(Number.isFinite))return;
      const g=m.isInstancedMesh?m:m.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      const b=g.boundingBox.clone().applyMatrix4(m.matrixWorld);
      if(b.isEmpty()||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))return;
      b.min.toArray().forEach((v,i)=>min[i]=Math.min(min[i],v));
      b.max.toArray().forEach((v,i)=>max[i]=Math.max(max[i],v));
    });
    if(!min.concat(max).every(Number.isFinite))throw Error('invalid or empty bounds: '+o.name);
    return {min,max};
  }
  return {d,profile,config,emit,findings,meshes,resolve,box};
}
async function main(){
  const args=parseArgs({options:{html:{type:'string'},out:{type:'string'},config:{type:'string'},profile:{type:'string',default:'generic'},freeze:{type:'boolean'},shots:{type:'boolean'}}}).values;
  assert(args.html&&args.out&&['generic','train'].includes(args.profile),'--html file --out NEW_DIR [--profile train] [--config rules.json] [--shots]');
  const config=args.config?JSON.parse(fs.readFileSync(args.config,'utf8')):{};
  validate(config);
  if(args.profile==='train')config.minDoorHeight??=1.8;
  const target=pathToFileURL(fs.realpathSync(args.html)).href;
  const out=path.resolve(args.out);
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.mkdirSync(out);
  const save=(file,data)=>fs.writeFileSync(path.join(out,file),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  const saved=path.join(__dirname,'../.chromium-path');
  const executablePath=process.env.REVIEW_CHROMIUM||(fs.existsSync(saved)?fs.readFileSync(saved,'utf8').trim():undefined);
  const browser=await chromium.launch({executablePath,args:process.env.REVIEW_SOFTWARE==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
  const report={version:1,htmlHash:require('./evidence.cjs').digest(fs.readFileSync(args.html)),html:path.basename(args.html),profile:args.profile,config,findings:[],errors:[],browser:browser.version()};
  try{
    const p=await browser.newPage({viewport:{width:960,height:600},serviceWorkers:'block'});
    p.on('pageerror',e=>report.errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,500))});
    await p.route('**/*',r=>r.request().url()===target?r.continue():r.abort());
    if(args.freeze&&config.motion)throw Error('--freeze cannot sample asynchronous motion');
    if(args.freeze)await p.addInitScript(()=>{window.requestAnimationFrame=()=>1});
    report.frozen=!!args.freeze;
    report.requestedShots=!!args.shots;
    await p.goto(target,{timeout:120000});
    const ready=await p.waitForFunction(()=>!!(window.__THREE_AUDIT__?.scene||window.APP?.ready&&window.APP._debug?.scene||window.__TERMINUS_DEBUG__?.scene),null,{timeout:30000,polling:150}).then(()=>true,e=>{if(e.name!=='TimeoutError')throw e;return false});
    if(!ready)report.findings.push({status:'UNKNOWN',code:'scene.noAdapter'});
    else{
      const ctx=await p.evaluateHandle(init,{profile:args.profile,config});
      report.meshes=await ctx.evaluate(({meshes})=>meshes.map(({id,o,visible})=>({id,visible,geometry:o.geometry?.type,material:o.material?.type,instances:o.count,role:o.userData?.audit?.role})));
      if(!report.meshes.length)report.findings.push({status:'UNKNOWN',code:'scene.noMeshes'});
      for(const [key,fn] of Object.entries(modules)){
        try{report[key]=await ctx.evaluate(fn)}
        catch(e){report.errors.push(key+': '+e.message)}
      }
      report.findings.push(...await ctx.evaluate(c=>c.findings));
      save('cameras.json',{views:report.views||[]});
      if(args.shots&&!report.views?.length)report.findings.push({status:'UNKNOWN',code:'camera.noShotPlan'});
      if(args.shots&&report.views?.length){
        report.shots=[];
        await ctx.evaluate(({d})=>{d.renderer.setAnimationLoop(null);if(d.controls)d.controls.enabled=false});
        for(const v of report.views){
          const data=await ctx.evaluate(({d},v)=>{
            const {camera,renderer,scene,composer}=d;
            camera.position.set(...v.pos);camera.lookAt(...v.tgt);camera.updateMatrixWorld();
            if(composer)composer.render(0);else renderer.render(scene,camera);
            return renderer.domElement.toDataURL('image/png');
          },v);
          assert(data.startsWith('data:image/png;base64,'));
          fs.writeFileSync(path.join(out,v.id+'.png'),Buffer.from(data.split(',')[1],'base64'));
          report.shots.push(v.id);
        }
      }
    }
  }catch(e){report.errors.push(e.message)}
  finally{await browser.close()}
  const counts={PASS:0,FAIL:0,WARN:0,UNKNOWN:0};
  for(const f of report.findings)counts[f.status]++;
  report.counts=counts;
  report.exit=report.errors.length?1:counts.FAIL?2:counts.UNKNOWN?3:0;
  save('audit.json',report);
  console.log(JSON.stringify({out,counts,errors:report.errors,exit:report.exit}));
  process.exitCode=report.exit;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={validate,init,modules};

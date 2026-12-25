// Local Chromium integration tests. No CDN or inference endpoint.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const {edgeContact}=require('./metrics.cjs');
const pixels=Buffer.alloc(40*40*4);
for(let i=5;i<35;i++)pixels[4*40*i]=255;
assert.deepEqual(edgeContact({width:40,height:40,data:pixels}).sides,['left']);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'three-review-'));
const write=(name,s)=>fs.writeFileSync(path.join(tmp,name),s);
function check(ok,...args) {
  const r=spawnSync(process.execPath,[path.join(__dirname,'review.cjs'),...args],{cwd:tmp,encoding:'utf8',timeout:75000});
  if(r.status!==(ok?0:1))throw Error(r.stdout+' '+r.stderr+' '+r.error);
  return r.stdout+r.stderr;
}
try {
  const scene=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
  <body style="margin:0"><canvas width="240" height="160"></canvas><script>
  let x=0; const c=document.querySelector('canvas').getContext('2d');
  function draw(){c.fillStyle='#122234';c.fillRect(0,0,240,160);c.fillStyle='#ffd069';c.fillRect(16+x,30,120,90);window.__THREE_GAME_DIAGNOSTICS__={x}}
  draw(); onkeydown=()=>{x+=30;draw()};onclick=onkeydown;
  window.__THREE_GAME_TEST_HOOKS__={seed(){},setState(state){return {state}},setPausedForScreenshot(){},seek(time){x=time;draw();return {time}}};
  </script>`;
  write('ok.html',scene);
  const plan=[{id:'still',seed:1,state:'ready',time:2},{id:'move',steps:[{keys:['ArrowRight'],expect:{field:'x',op:'changed'}}]},
    {id:'touch',mobile:true,steps:[{tap:[70,60],expect:{field:'x',op:'eq',value:30}}]}];
  write('plan.json',JSON.stringify(plan.map(s=>({...s,viewport:{width:320,height:260},waitMs:10}))));
  const run=(ok,src,out,...args)=>check(ok,'--html',src,'--out',out,'--plan','plan.json',...args);
  run(true,'ok.html','a');
  check(true,'--verify','a');
  const {audit}=require('./art.cjs');
  audit(path.join(tmp,'a'),true);
  assert.throws(()=>audit(path.join(tmp,'a'),true),/EEXIST/);
  assert.equal(audit(path.join(tmp,'a')).pending.length,3);
  const art=JSON.parse(fs.readFileSync(path.join(tmp,'a/art.json'),'utf8'));
  const save=()=>write('a/art.json',JSON.stringify(art));
  for(const e of art.entries)Object.assign(e,{result:'pass',focus:'矩形',region:'左侧',observation:'测试记录'});
  save();assert.deepEqual(audit(path.join(tmp,'a')).issues,[]);
  const first=art.entries[0],hash=first.hash;
  first.hash='bad';save();assert.throws(()=>audit(path.join(tmp,'a')),/wrong screenshot/);
  first.hash=hash;first.result='fail';save();assert.throws(()=>audit(path.join(tmp,'a')),/missing repair/);
  first.repair='检查偏移';save();assert.deepEqual(audit(path.join(tmp,'a')).issues,['still']);
  art.entries.pop();save();assert.throws(()=>audit(path.join(tmp,'a')),/missing or extra/);
  console.log('PASS art manifest, pending, mismatch, rejection, required repair and coverage');
  run(true,'ok.html','b','--baseline','a');
  write('changed.html',scene.replace('ffd069','88ccff'));
  assert.match(run(false,'changed.html','c','--baseline','a'),/visual change/);
  // Real captures with controlled palette and outline changes. Judgments are fixtures.
  write('shape.html',scene.replace('120,90','60,115'));
  run(true,'changed.html','paint');
  run(true,'shape.html','shape');
  const {compare}=require('./design.cjs');
  function pair(name,other){
    const file=path.join(tmp,name+'.json');
    const call=mode=>compare(mode,file,path.join(tmp,'a'),'still',path.join(tmp,other),'still');
    call('init');
    assert.throws(()=>call('init'),/EEXIST/);
    assert.equal(call('check').result,'unseen');
    const d=JSON.parse(fs.readFileSync(file,'utf8'));
    const verify=()=>{fs.writeFileSync(file,JSON.stringify(d));return call('check')};
    Object.assign(d,{keep:'背景与位置',conditions:'同视口同状态',target:'structure',
      leftFact:'横向暖色矩形',rightFact:'横向冷色矩形',changed:['surface'],result:'pass',reason:'只改前景颜色'});
    return {d,verify};
  }
  const paint=pair('palette','paint');
  assert.throws(paint.verify,/not observed/);
  paint.d.result='fail';
  assert.throws(paint.verify,/missing repair/);
  paint.d.repair='修改外轮廓';
  assert.equal(paint.verify().result,'fail');
  Object.assign(paint.d,{target:'surface',result:'pass',repair:''});
  assert.equal(paint.verify().result,'pass');
  paint.d.left.hash='bad';
  assert.throws(paint.verify,/mismatch/);
  const changed=pair('outline','shape');
  Object.assign(changed.d,{changed:['structure'],rightFact:'纵向暖色矩形',reason:'宽高关系改变'});
  assert.equal(changed.verify().result,'pass');
  const same=pair('same','b');
  assert.throws(same.verify,/identical PNG/);
  console.log('PASS design comparison, palette vs structure, unchanged, unseen, mismatch and repair');
  // End-to-end workflow on a Canvas fixture. No actual aesthetic judgment here.
  const wf=require('./workflow.cjs'),stage=require('./stage.cjs');
  const work=path.join(tmp,'work'),policy={goal:'矩形左上角可见',views:['still'],skip:'Canvas 2D，无三维网格'};
  const item={id:'panel',brief:'单一矩形',solo:policy,join:policy};
  const task={master:'色彩测试',contract:'画布坐标',modules:[item],final:policy};
  assert.throws(()=>wf.validate({...task,modules:[item,item]}));
  assert.throws(()=>wf.validate({...task,modules:[{...item,needs:['panel']}]}));
  write('job.json',JSON.stringify(task));
  const act=(op,...args)=>wf.main([op,work,...args]);
  act('init',path.join(tmp,'job.json'));
  const single=path.join(tmp,'ok.html'),shots=path.join(tmp,'one.json');
  write('one.json','[{"id":"still","viewport":{"width":320,"height":260},"waitMs":5}]');
  write('work/panel/source.js','c.fillRect(16+x,30,120,90)');
  assert.throws(()=>act('capture','panel.join','premature',single,shots),/尚未验收/);
  assert.throws(()=>act('capture','panel.solo','bad',single,shots),/任务书/);
  write('work/panel/PROMPT.md','检查位置、边界和填色。');
  write('missing.json','[{"id":"other"}]');
  assert.throws(()=>act('capture','panel.solo','wrong',single,path.join(tmp,'missing.json')),/机位/);
  write('joined.html',scene.replace('122234','233546'));
  for(const [key,id,file] of [['panel.solo','solo',single],['panel.join','joined',path.join(tmp,'joined.html')],['final','end',path.join(tmp,'joined.html')]]){
    if(key==='panel.join')assert.throws(()=>act('capture',key,'repeat',single,shots),/回装/);
    act('capture',key,id,file,shots);
    const dir=path.join(work,'runs',id);
    assert.throws(()=>act('accept',id),/待看图/);
    const record=path.join(dir,'images','art.json');
    const a=JSON.parse(fs.readFileSync(record));
    Object.assign(a.entries[0],{result:'pass',focus:'矩形',region:'左侧',observation:'自测样例'});
    fs.writeFileSync(record,JSON.stringify(a));
    fs.writeFileSync(path.join(dir,'decision.json'),JSON.stringify({goal:policy.goal,observation:'测试',preserve:'左侧',limits:'二维',result:'pass'}));
    assert(!stage.check(path.join(tmp,'changed.html'),dir,policy).ok);
    assert(!stage.check(file,dir).ok);
    act('accept',id);
  }
  assert(act('status').done);
  write('work/panel/source.js','different');
  assert(act('status').status.every(x=>!x.ok));
  write('work/panel/source.js','c.fillRect(16+x,30,120,90)');
  assert(act('status').done);
  fs.appendFileSync(path.join(work,'runs','solo','images','still.png'),'tamper');
  assert(act('status').status.every(x=>!x.ok));
  console.log('PASS workflow solo/join/final, dependency, pending, coverage, wrong HTML, source drift and tamper');
  write('frame.html',scene.replace('draw(); onkeydown','function tick(){draw();requestAnimationFrame(tick)}tick(); onkeydown'));
  write('frame.json','[{"id":"limited","stopAfterFrames":2,"waitMs":5}]');
  check(true,'--html','frame.html','--out','limited','--plan','frame.json');
  check(true,'--verify','limited');
  console.log('PASS frame-limited static capture');
  write('bad.html','<canvas></canvas><script>console.error("bad scene")</script>');
  assert.match(check(false,'--html','bad.html','--out','d'),/uniform\/empty/);
  fs.appendFileSync(path.join(tmp,'a/still.png'),'tampered');
  assert.match(check(false,'--verify','a'),/artifact changed/);
  write('fail.json',JSON.stringify([{id:'wrong',steps:[{keys:['ArrowRight'],expect:{field:'x',op:'eq',value:90}}]}]));
  assert.match(check(false,'--html','ok.html','--plan','fail.json','--out','e'),/step 1 failed/);
  write('gl.html',`<canvas width="300" height="150"></canvas><script>
  const gl=document.querySelector('canvas').getContext('webgl2',{preserveDrawingBuffer:true});
  if(!gl) throw Error('WebGL2 unavailable');
  gl.clearColor(0.2,0.3,0.5,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.SCISSOR_TEST);
  gl.scissor(30,20,50,50);gl.clearColor(1,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
  </script>`);
  write('gl.json',JSON.stringify([{id:'webgl',waitMs:20}]));
  check(true,'--html','gl.html','--plan','gl.json','--out','gl');
  // Tiny in-page fixtures exercise the CLI, serialization and negative cases.
  const fixture=`<!doctype html><script>
  const point=(x,y,z)=>({toArray:()=>[x,y,z]});
  const box=(y)=>({clone(){return this},applyMatrix4(){return this},isEmpty(){return false},min:point(0,y,0),max:point(1,y+1,1)});
  const pos={count:3,getX:i=>+(i===1),getY:i=>+(i===2),getZ:()=>0};
  const scene={children:[],updateMatrixWorld(){},traverse(fn){this.children.forEach(fn)}};
  function item(name,y){
    const m={name,isMesh:true,visible:true,matrixWorld:{elements:[1]},updateWorldMatrix(){},traverse(fn){fn(this)},
      geometry:{attributes:{position:pos},boundingBox:box(y)},material:{type:'test'}};
    scene.children.push(m);return m;
  }
  const leaf=item('leaf',1),floor=item('floor',0);
  window.__THREE_AUDIT__={scene,renderer:{render(){}},camera:{isPerspectiveCamera:true,aspect:1,fov:50,near:.1,far:100},
   seek(t){leaf.geometry.boundingBox=box(1-t)}};
  </script>`;
  write('fixture.html',fixture);
  const rules={focus:'leaf',contacts:[{object:'leaf',support:'floor',tolerance:0}],dimensions:[{object:'leaf',axis:'y',min:.99,max:1.01}],motion:{times:[0,.5],pairs:[['leaf','floor']]}};
  function inspect(name,code,config){
    write('rules.json',JSON.stringify(config));
    const r=spawnSync(process.execPath,[path.join(__dirname,'scene-inspector.cjs'),'--html','fixture.html','--out',name,'--config','rules.json'],{cwd:tmp,encoding:'utf8',timeout:75000});
    assert.equal(r.status,code,r.stderr+r.stdout);
    return JSON.parse(fs.readFileSync(path.join(tmp,name,'audit.json'),'utf8'));
  }
  const ok=inspect('good',0,rules);
  assert.equal(ok.views.length,6);assert.equal(ok.counts.PASS,2);
  assert.equal(ok.motion[0].hit,false);assert.equal(ok.motion[1].hit,true);
  assert(ok.findings.some(f=>f.code==='motion.possibleCollision'));
  assert.equal(inspect('missing',3,{focus:'absent'}).counts.UNKNOWN,1);
  write('fixture.html',fixture.replace('getX:i=>+(i===1)','getX:i=>NaN'));
  const broken=inspect('broken',2,{dimensions:[{object:'leaf',axis:'x',min:2,max:3}]});
  assert(broken.findings.some(f=>f.code==='geometry.nonfinite'));
  assert(broken.findings.some(f=>f.code==='space.extent'&&f.status==='FAIL'));
  const {modules,validate}=require('./scene-inspector.cjs');
  assert.throws(()=>validate({motion:{times:[-1],pairs:[]}}));
  const found=[];
  const ctx={emit:(s,c)=>found.push(c),meshes:[{id:'test',o:{geometry:{attributes:{position:{count:3,getX:()=>0,getY:()=>0,getZ:()=>0}}},material:{map:{image:{width:1}}}}}]};
  modules.materials(ctx);modules.geometry(ctx);
  assert(found.includes('material.missingUV')&&found.includes('geometry.zeroArea'));
  const rt={depthBuffer:false},sc={traverse(){},overrideMaterial:{fragmentShader:'varying float vViewZ;'}};
  const renderer={getRenderTarget:()=>rt,render(){},setRenderTarget(){}};
  const composer={render:()=>renderer.render(sc)};
  modules.render({...ctx,d:{renderer,composer,scene:sc}});
  assert(found.includes('render.depthPrepassNoDepth'));
  found.length=0;rt.depthBuffer=true;modules.render({...ctx,d:{renderer,composer,scene:sc}});
  assert(!found.includes('render.depthPrepassNoDepth'));
  console.log('PASS scene audit CLI, geometry, materials, constraints, motion, camera and depth controls');
  console.log('PASS WebGL2, capture, keyboard, touch, baseline, changed pixels, blank, tamper, failed input');
} finally {fs.rmSync(tmp,{recursive:true,force:true})}

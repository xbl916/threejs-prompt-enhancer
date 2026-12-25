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
  console.log('PASS WebGL2, capture, keyboard, touch, baseline, changed pixels, blank, tamper, failed input');
} finally {fs.rmSync(tmp,{recursive:true,force:true})}

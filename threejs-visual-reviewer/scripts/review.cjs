#!/usr/bin/env node
// Adapted from inspect-threejs-canvas.mjs (MIT, see LICENSE.upstream).
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {parseArgs}=require('node:util');
const {randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const {computePixelMetrics,edgeContact,readGpuInfo,checkRenderBudget}=require('./metrics.cjs');
const {prepare,play,compare}=require('./regression.cjs');
const {verify,digest,valid}=require('./evidence.cjs');
const {isDeepStrictEqual}=require('node:util');
const save=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const args=parseArgs({options:Object.fromEntries(['assets','html','url','out','baseline','plan','verify'].map(k=>[k,{type:'string'}]))}).values;
const range=(v,l,h)=>Number.isFinite(v)&&v>=l&&v<=h;
function validate(plan) {
  assert(Array.isArray(plan)&&plan.length>0&&plan.length<=32,'plan: array of 1–32 captures');
  const ids=new Set();
  for(const s of plan) {
    assert(valid(s.id)&&!ids.has(s.id),'invalid/duplicate capture id');
    ids.add(s.id);
    assert(Object.keys(s).every(k=>['id','viewport','mobile','selector','seed','state','time','steps','waitMs','stopAfterFrames','tolerance','maxDiff'].includes(k)),'unknown capture option');
    assert(s.mobile===undefined||typeof s.mobile==='boolean');
    s.viewport??=s.mobile?{width:390,height:844}:{width:1280,height:720};
    for(const n of [s.viewport.width,s.viewport.height]) assert(Number.isInteger(n)&&range(n,64,4096));
    assert(s.state==null||valid(s.state));
    assert(s.seed==null||Number.isSafeInteger(s.seed));
    assert(s.time==null||range(s.time,0,1e7));
    assert(range(s.waitMs??350,0,10000)&&range(s.maxDiff??0.01,0,1)&&range(s.tolerance??20,0,255));
    assert(s.selector===undefined||typeof s.selector==='string');
    if(s.stopAfterFrames!=null) assert(Number.isInteger(s.stopAfterFrames)&&range(s.stopAfterFrames,1,600)&&
      s.steps==null&&s.time==null&&s.state==null&&s.seed==null,'frame limit only supports static inspection');
    if(s.steps!=null) {
      assert(Array.isArray(s.steps)&&s.steps.length>0&&s.steps.length<=40&&s.time==null,'invalid steps or conflicting seek');
      assert(s.steps.some(step=>step.expect),'playback requires an assertion');
      for(const a of s.steps) {
        const kinds=['keys','click','drag','tap','wait'].filter(k=>a[k]!=null);
        assert(kinds.length===1&&range(a.ms??100,0,5000),'invalid step');
        const k=kinds[0];
        if(k==='keys') assert(Array.isArray(a.keys)&&a.keys.length>0&&a.keys.length<=8&&a.keys.every(x=>typeof x==='string'));
        else if(k==='wait') assert(a.wait===true);
        else assert(Array.isArray(a[k])&&a[k].length===(k==='drag'?4:2)&&a[k].every(Number.isFinite)&&(k!=='tap'||s.mobile));
        if(a.expect) assert(typeof a.expect.field==='string'&&['eq','gte','lte','changed'].includes(a.expect.op),'bad assertion');
      }
    }
  }
  return plan;
}

async function capture(context,s,run,source,base) {
  const {id}=s,selector=s.selector??'canvas',out=path.join(run.dir,id);
  const page=await context.newPage();
  const limited=s.stopAfterFrames!=null;
  page.setDefaultTimeout(limited?90000:10000);
  if(limited) await page.addInitScript(limit=>{
    const request=window.requestAnimationFrame.bind(window);
    let last,frames=0;
    window.requestAnimationFrame=cb=>request(t=>{
      if(t!==last){last=t;frames++}
      if(frames<=limit) cb(t);
      if(frames===limit) window.__reviewFramesReady=true;
    });
  },s.stopAfterFrames);
  const r={runId:run.id,spec:s,state:s.state??null,time:s.time??null,errors:[],hashes:{},log:[],ok:false};
  const error=e=>{if(r.errors.length<20)r.errors.push(String(e).slice(0,600))};
  const write=(suffix,data)=>{fs.writeFileSync(out+suffix,data);r.hashes[suffix]=digest(data)};
  page.on('pageerror',e=>error(e.message));
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|Shader Error|VALIDATE_STATUS.*false/i.test(m.text()))error(m.text())});
  page.on('response',res=>{if(res.status()>=400)error('HTTP '+res.status()+' '+res.url().split('?')[0])});
  page.on('requestfailed',req=>error((req.failure()?.errorText||'network')+' '+req.url().split('?')[0]));
  // Block remote dependencies. This is for trusted local scenes, not a sandbox.
  await context.route('**/*',route=>{
    const u=route.request().url();
    if(source.html!=null&&u===source.url&&source.file)return route.continue();
    if(source.html!=null&&u===source.url)
      return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:source.html});
    if(source.html==null&&new URL(u).origin===source.origin) return route.continue();
    error('blocked '+u.split('?')[0]);
    return route.abort();
  });
  await context.routeWebSocket('**/*',ws=>{
    const u=new URL(ws.url());
    if(source.html==null&&u.host===new URL(source.url).host) ws.connectToServer();
    else {error('blocked websocket');ws.close()}
  });
  let timer;
  try {
    const work=async()=>{
      await page.goto(source.url,{waitUntil:'load',timeout:limited?120000:15000});
      const canvas=page.locator(selector).first();
      await canvas.waitFor({state:'visible',timeout:limited?90000:5000});
      if(limited)await page.waitForFunction(()=>window.__reviewFramesReady===true,null,{polling:100});
      if(limited){
        await page.evaluate(async()=>{await document.fonts.ready});
        await new Promise(resolve=>setTimeout(resolve,s.waitMs??350));
      }else await prepare(page,s);
      r.state=s.state??null;r.time=s.time??null;
      if(s.steps) await play(page,s.steps,r.log);
      if(args.assets){
        r.mounted=await page.evaluate(()=>window.__threeMounted);
        assert.deepEqual(r.mounted,args.assets.split(','),'模块没有全部执行');
      }
      r.gpu=await readGpuInfo(page,selector);
      const rect=await canvas.boundingBox();
      const info=await canvas.evaluate(c=>({
        buffer:{width:c.width,height:c.height},
        renderer:window.__THREE_GAME_DIAGNOSTICS__?.renderer??null,
        isCanvas:c instanceof HTMLCanvasElement
      }));
      assert(info.isCanvas&&rect&&info.buffer.width&&info.buffer.height,'invalid canvas');
      r.drawingBuffer=info.buffer;
      r.budget=checkRenderBudget(info.renderer,s.mobile?'mobile':'desktop');
      const shot=await page.screenshot({scale:'css',omitBackground:true});
      write('.png',shot);
      const image=PNG.sync.read(shot);
      r.actualViewport={width:image.width,height:image.height};
      if(image.width!==s.viewport.width || image.height!==s.viewport.height)
        error('viewport mismatch; check viewport meta and page scaling');
      const x=Math.max(0,Math.floor(rect.x)),y=Math.max(0,Math.floor(rect.y));
      const width=Math.min(image.width,Math.ceil(rect.x+rect.width))-x;
      const height=Math.min(image.height,Math.ceil(rect.y+rect.height))-y;
      assert(width>=32&&height>=32,'visible canvas area too small');
      const crop=new PNG({width,height});
      PNG.bitblt(image,crop,x,y,width,height,0,0);
      r.canvas={x,y,width,height};
      write('.canvas.png',PNG.sync.write(crop));
      r.metrics=computePixelMetrics(crop);
      r.edgeContact=edgeContact(crop);
      let visible=0,variation=0,first;
      const data=crop.data;
      for(let i=0;i<data.length;i+=4) {
        if(data[i+3]<8)continue;
        visible++;
        first??=i;
        for(let k=0;k<4;k++) {
          if(Math.abs(data[i+k]-data[first+k])>8){variation++;break}
        }
      }
      r.visiblePixels=visible;r.changedFromFirst=variation;
      r.nonblank=visible>256&&variation>Math.max(8,visible*0.0001);
      if(!r.nonblank)error('uniform/empty canvas region: inspect manually');
      if(base) {
        const previous=base.reports.get(id);
        assert(previous&&isDeepStrictEqual(s,previous.spec),'baseline spec mismatch: '+id);
        r.baselineRun=base.manifest.runId;
        r.diff=compare(shot,fs.readFileSync(path.join(args.baseline,id+'.png')),out+'.diff.png',s);
        r.hashes['.diff.png']=digest(fs.readFileSync(out+'.diff.png'));
        if(!r.diff.ok)error('visual change exceeds tolerance');
      }
    };
    await Promise.race([work(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('capture timed out')),limited?240000:45000)})]);
  } catch(e) {
    error(e.message);
    if(!r.hashes['.png']) {
      try {write('.png',await page.screenshot({timeout:2000,scale:'css'}))} catch {}
    }
  } finally {
    clearTimeout(timer);
    await context.close();
  }
  r.ok=r.errors.length===0&&r.nonblank===true;
  save(out+'.json',r);
  console.log(JSON.stringify({id,ok:r.ok,image:r.hashes['.png']?out+'.png':null,software:r.gpu?.softwareRendered,diff:r.diff?.ratio,inspectEdges:r.edgeContact?.sides,errors:r.errors.slice(0,3)}));
  return {spec:s,hash:digest(fs.readFileSync(out+'.json'))};
}

async function main(){
  if(args.verify){
    const data=verify(args.verify);
    console.log('verified',data.manifest.runId,data.reports.size);
    return;
  }
  assert(!!args.html!==!!args.url,'use --html index.html OR --url http://127.0.0.1:PORT/');
  const url=new URL(args.url||'http://127.0.0.1/index.html');
  assert(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&!url.username&&!url.password,'only local HTTP');
  const source={url:url.href,origin:url.origin,html:args.html?fs.readFileSync(args.html,'utf8'):null};
  if(args.assets&&args.html){
    source.url=require('node:url').pathToFileURL(path.resolve(args.html)).href;
    source.file=true;
  }
  const plan=validate(args.plan?JSON.parse(fs.readFileSync(args.plan,'utf8')):[{id:'desktop'},{id:'mobile',mobile:true}]);
  const base=args.baseline?verify(args.baseline):null;
  if(base)assert(base.reports.size===plan.length&&plan.every(s=>isDeepStrictEqual(s,base.reports.get(s.id)?.spec)),'baseline must use identical plan');
  const run={id:randomUUID()};
  run.dir=path.resolve(args.out||path.join('review-runs',run.id));
  fs.mkdirSync(path.dirname(run.dir),{recursive:true});
  fs.mkdirSync(run.dir); // never overwrite earlier evidence
  const manifest={version:1,runId:run.id,planHash:digest(JSON.stringify(plan)),captures:[],
    htmlHash:source.html==null?null:digest(source.html),baselineRun:base?.manifest.runId??null};
  const saved=path.join(__dirname,'../.chromium-path');
  const executablePath=process.env.REVIEW_CHROMIUM||(fs.existsSync(saved)?fs.readFileSync(saved,'utf8').trim():undefined);
  const browser=await chromium.launch({executablePath,
    args:process.env.REVIEW_SOFTWARE==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
  try{
    manifest.browser=browser.version();
    for(const s of plan) {
      const context=await browser.newContext({viewport:s.viewport,deviceScaleFactor:1,
        isMobile:!!s.mobile,hasTouch:!!s.mobile,serviceWorkers:'block',acceptDownloads:false});
      manifest.captures.push(await capture(context,s,run,source,base));
    }
    save(path.join(run.dir,'manifest.json'),manifest);
    console.log('evidence:',run.dir);
    verify(run.dir);
  } finally {await browser.close()}
}
main().catch(e=>{console.error('FAIL',e.message);process.exitCode=1});

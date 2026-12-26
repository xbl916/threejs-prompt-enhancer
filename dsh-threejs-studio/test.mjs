import http from 'node:http'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {Studio} from './engine.js'
import {json,save,sha,read,fingerprint} from './build.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
delete process.env.DSH_THREE_MODEL
delete process.env.DSH_THREE_PROVIDER
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'))
const skills=process.env.DSH_THREE_SKILLS||path.resolve('..')
const plan={contract:'Y 向上，中央一个红色长方体',eye:[4,2,6],target:[0,0,0],modules:[{id:'shell',goal:'红色盒体，宽两米',center:[0,0,0],span:3,dimensions:[{object:'casePart',axis:'x',min:1.9,max:2.1}]}]}

plan.modules.push({id:'plinth',goal:'底座',center:[0,-.6,0],span:4,dimensions:[{object:'basePart',axis:'x',min:2.9,max:3.1}]})
let generated=0,images=0,pairs=0
const config={provider:'fixture',model:'test',tokens:4096,width:400,height:260,retries:1}
let choice={provider:'host',model:'initial',reasoningEffort:'high'}
const agentDefaultModel={currentSelection(){return {...choice}}}
const ctx={agentDefaultModel,attachments:{async saveImage({data,mediaType}){assert.equal(mediaType,'image/png');assert.equal(data[1],80);images++;return {id:'test'+images}}},llm:{async *stream(req){
  assert.equal(req.model,'initial')
  assert.equal(req.provider,'host')
  assert.equal(req.reasoningEffort,'high')
  choice={provider:'next',model:'replacement'}
  assert.equal(req.messages.length,1)
  const parts=req.messages[0].content
  let text
  if(req.system.includes('你是独立视觉验收员')){
    assert.equal(parts[1].type,'image')
    if(parts[2]){assert.equal(parts[2].type,'image');pairs++}
    text=JSON.stringify({region:'中间',result:'pass',observation:'模拟响应，非真实视觉评分'})
  }else if(req.system.includes('只输出一个完整 JavaScript')){
    generated++
    text='export default function({THREE:T,group}){const m=new T.Mesh(new T.BoxGeometry('+(generated===1?1:2)+',1,1),new T.MeshStandardMaterial({color:0xff3311}));m.name="casePart";group.add(m)}'
    if(generated===3)text='export default function({THREE:T,group}){const m=new T.Mesh(new T.BoxGeometry(3,.2,2),new T.MeshStandardMaterial({color:0x4488ff}));m.position.y=-.6;m.name="basePart";group.add(m)}'
  }else if(req.system.includes('本次只修正指定字段')){
    assert.equal(JSON.parse(parts[0].text).field,'dimensions')
    text=JSON.stringify({value:plan.modules[0].dimensions})
  }else if(req.system.includes('{contract,eye,target}'))text=JSON.stringify({...plan,modules:undefined})
  else if(req.system.includes('依赖组在前'))text=JSON.stringify({modules:plan.modules.map(({id,goal})=>({id,goal,kind:'physical'}))})
  else if(req.system.includes('字段 method')){
    const unit=JSON.parse(parts[0].text).module.id
    text=JSON.stringify({...plan.modules.find(m=>m.id===unit),method:'遵守尺寸',criteria:['检查结构与比例'],...(unit==='shell'?{dimensions:[]}:{})})
  }else if(req.system.includes('keyScale')){
    assert.equal(parts[1].type,'image')
    text=JSON.stringify({reason:'保留造型，微调亮度',keyScale:1,exposure:1.02,ambientScale:1})
  }
  else text='在中间制作红色盒体，校验两米宽度'
  yield {type:'text-delta',text}
  yield {type:'block-end',block:{type:'text',text}}
  yield {type:'finish',reason:{kind:'stop'}}
}}}
console.log('fixture',root)
const wait=async s=>{while(s.active)await s.pending}
let s=new Studio(ctx,root,skills)
if(process.argv[2]){
  const folder=path.resolve(process.argv[2]),dest=path.join(root,'imports/ocean')
  fs.mkdirSync(dest)
  for(const part of ['src','template.html'])fs.cpSync(path.join(folder,part),path.join(dest,part),{recursive:true})
  const j=s.start({prompt:'原件测试',config,source:'ocean',rules:{dimensions:[{object:'train_nose',axis:'z',min:12.5,max:14}]}})
  await wait(s)
  console.log(j.status,j.events.at(-1),j.runs.at(-1).counts)
  assert.equal(j.status,'需处理');assert.match(j.events.at(-1).msg,/space.extent/)
  assert(!j.output)
  console.log('PASS existing project rejected despite fixture pass')
}else{
  const j=s.start({prompt:'测试模块',config})
  const k=s.start({prompt:'排队',config});s.pause(k)
  await wait(s)
  console.log(j.status,j.events.slice(-3),generated,images)
  assert.equal(j.status,'已通过');assert.equal(k.status,'已暂停')
  assert.equal(j.artifacts['spec/shell'].dimensions[0].object,'casePart')
  assert.equal(j.requests.filter(r=>r.role==='模块拆分').length,1)
  assert.equal(j.requests.filter(r=>r.role.startsWith('局部修复')).length,1)
  assert.equal(j.artifacts.polish.exposure,1.02)
  assert.equal(generated,3);assert.equal(pairs,8);assert.equal(j.accepted.length,2);assert(images>=25)
  assert(!j.runs[0].ok&&j.runs.length===6&&j.runs.slice(1).every(r=>r.ok))
  s=new Studio(ctx,root,skills)
  assert.equal(s.jobs.get(j.id).status,'已通过')
  assert.equal(fingerprint(s.file(j.id,j.output)),j.runs.at(-1).seal)
  console.log('PASS retry, independent image calls, serial queue, reload, source + evidence seal')
}

if(!process.argv[2]){
const require=createRequire(process.cwd()+'/test.mjs')
const {apply}=await import(pathToFileURL(process.cwd()+'/index.js'))
const {chromium}=createRequire(path.resolve(skills,'threejs-visual-reviewer/package.json'))('playwright')
let r,stop
process.env.DSH_THREE_ROOT=root
process.env.DSH_THREE_SKILLS=skills
let release
const waiting=new Promise(resolve=>release=resolve)
const used=[],limits=[]
save(path.join(root,'settings.json'),config)
apply({agentDefaultModel,webServer:{register(route){r=route;return ()=>{r=null}}},effect(fn){stop=fn()},llm:{listProviders(){return [{id:'fixture',name:'Qwen4 本地测试'}]},async *stream(q){limits.push(q.maxTokens);yield {type:'reasoning-delta',text:'test'};used.push([q.provider,q.model,q.reasoningEffort]);if(used.length===1){
    await new Promise(resolve=>q.signal.addEventListener('abort',resolve,{once:true}));q.signal.throwIfAborted()
  }
  await waiting
  yield {type:'block-end',index:0,block:{type:'reasoning',text:'test'}}
  yield {type:'text-delta',index:1,text:'<img src=x>'}
  yield {type:'usage',usage:{inputTokens:123,outputTokens:456}}
  yield {type:'finish',reason:{kind:'max-tokens'}}}}})
assert.equal(r.auth,'required')
const server=http.createServer((req,res)=>{
  if(req.url!=='/test-shell')return r.handler(req,res)
  res.setHeader('Content-Type','text/html')
  res.end('<iframe src="/threejs-studio"></iframe>')
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
let url='http://127.0.0.1:'+server.address().port+r.path
const saved=path.join(skills,'threejs-visual-reviewer/.chromium-path')
const b=await chromium.launch({executablePath:process.env.REVIEW_CHROMIUM||(fs.existsSync(saved)?read(saved).trim():undefined)})
try{
const p=await b.newPage({viewport:{width:1150,height:770}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
const count=async()=>await (await fetch(url+'?op=count')).json()
assert.deepEqual(await count(),{pending:1})
await p.goto(new URL('/test-shell',url).href)
await p.frameLocator('iframe').locator('#new').waitFor({timeout:8000})
assert.match((await p.goto(url)).headers()['content-security-policy'],/frame-ancestors 'self'/)
await p.evaluate(()=>{
  const entries={}
  window.__ModuleLoader__={load({id,factory}){
    const mod=factory(()=>({createElement:(tag,props)=>({tag,props})}))
    mod.apply({slots:{inject:(_,fn)=>fn(),register:(meta,view)=>{
      entries[meta.name]=[meta.key||meta.id,meta.label?.()||null]
      if(meta.name==='main')entries.main.push(view().props.src)
    }}})
    entries.pkg=id
  }}
  window.testEntries=entries
})
await p.evaluate(read(new URL('./client.js',import.meta.url)))
const registrations=await p.evaluate(()=>window.testEntries)
assert.equal(registrations.pkg,'dsh-threejs-studio')
assert.deepEqual(registrations.main,['threejs-studio',null,'/threejs-studio'])
assert.deepEqual(registrations['sidebar.panellist'],['threejs-studio','3D 制作台'])
assert.equal(registrations['sidebar.panellist.trailing'][0],registrations.main[0])
console.log('PASS navigation slots, same-origin frame, count excludes completed tasks')
await p.waitForSelector('.job',{timeout:5000})
await p.locator('.job').filter({hasText:'测试模块'}).click()
await p.waitForSelector('#body img',{timeout:7000})
assert.equal(await p.locator('.track div').count(),11)
await p.locator('[data-result="spec/shell"]').click()
await p.locator('#resultText').filter({hasText:'casePart'}).waitFor({timeout:5000})
await p.locator('#result button').click()
await p.screenshot({path:path.join(root,'panel.png')})
const jobs=await (await fetch(url+'?op=jobs')).json()
for(const j of jobs){
 const res=await fetch(url+'?op=download&id='+j.id)
 assert.equal(res.status,j.ready?200:400)
}
await p.setViewportSize({width:390,height:844})
assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
assert.match(await p.textContent('#selection'),/next.*replacement/)
assert.equal(await p.locator('#provider,#model').count(),0)
await p.click('#new')
await p.fill('#prompt','仅界面测试')
await p.click('#start')
assert.equal(await p.locator('#stream').textContent(),'正在推理')
await p.waitForFunction(()=>document.querySelector('#reasoning').textContent==='test',null,{timeout:6000})
assert.equal(await p.locator('#text').textContent(),'')
await p.click('[data-op="pause"]',{timeout:6000})
await p.waitForSelector('[data-op="resume"]',{timeout:7000})
assert.deepEqual(used,[['next','replacement',undefined]])
assert(!('model' in json(path.join(root,'settings.json'))))
choice={provider:'other',model:'second',reasoningEffort:'low'}
await p.click('[data-op="adjust"]')
await p.fill('#limit','65536')
await p.click('#again')
await p.waitForSelector('[data-op="pause"]',{timeout:8000})
assert.deepEqual(await count(),{pending:2})
assert.equal((await (await fetch(url+'?op=jobs')).json())[0].tokens,65536)
assert.equal(limits[1],65536)
assert.deepEqual(used[1],['other','second','low'])
release()
await p.waitForFunction(()=>document.querySelector('#why').textContent.includes('max-tokens'),null,{timeout:7000})
assert.equal(await p.locator('#text').textContent(),'<img src=x>')
assert.equal(await p.locator('#text img').count(),0)
assert.equal(await p.locator('#reasoning').textContent(),'test')
assert.match(await p.locator('#usage').textContent(),/输出 456.*推理 未报告/)
const current=(await (await fetch(url+'?op=jobs')).json())[0]
assert.equal(current.truncated.role,'提示词增强')
assert.equal(current.requests.length,2)
await p.waitForSelector('[data-op="resume"]',{timeout:6000})
await p.selectOption('#history',current.requests[0].id)
await p.waitForFunction(()=>document.querySelector('#why').textContent.includes('paused'),null,{timeout:5000})
assert.equal(await p.locator('#text').textContent(),'')
assert.equal(await p.locator('#reasoning').textContent(),'test')
const other=jobs[0].id
assert.equal((await fetch(url+'?op=trace&id='+other+'&request='+current.requests[1].id)).status,400)
assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
console.log('PASS live deltas, partial output, token report, raw text, paused history, request isolation')
assert.deepEqual(errors,[])
console.log('PASS DSH default selection, job snapshot, legacy settings, new provider and effort on resume')
const finished=jobs.find(x=>x.ready)
const html=s.file(finished.id,s.jobs.get(finished.id).output,'index.html')
fs.appendFileSync(html,'<!-- test -->')
assert.equal((await fetch(url+'?op=download&id='+finished.id)).status,400)
console.log('PASS panel, mobile, downloads, auth declaration, start, pause and resume')
}finally{await b.close();await stop();server.close();assert(!r)}
}

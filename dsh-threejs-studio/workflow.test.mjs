import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {pipeline} from './workflow.js'
import {Studio} from './engine.js'
import {save} from './build.js'

const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio20-'))
const world={eye:[3,2,5],target:[0,0,0],contract:'Y 向上'}
const legacy={...world,modules:[{id:'light',goal:'晨光',center:[0,0,0],span:4,dimensions:[]}]}
const request=randomUUID()
save(path.join(root,request+'.json'),{response:JSON.stringify(legacy)})
const prev={id:'old',config:{retries:1},requests:[{role:'拆分规划',id:request,finish:'stop'}],accepted:[]}
const fake={file:(_,f)=>path.join(root,f),log(){}}
let seen=[]
const ask=async(role,sys,payload)=>{
  seen.push(role)
  if(role.startsWith('局部修复')){
    assert.equal(JSON.parse(payload).field,'modules.0.kind')
    return '{"value":"lighting"}'
  }
  if(role.startsWith('模块任务书'))return '表现晨光'
  if(role.startsWith('模块技术设计'))return '{"method":"光与材质","criteria":["检查高光渐变"]}'
  throw Error(role)
}
const resume=async state=>{
  const pipe=pipeline(fake,state,'',ask,new AbortController().signal)
  await pipe.plan()
  return pipe.prepare(state.plan.modules[0])
}
const recovered=await resume(prev)
assert.deepEqual(recovered.dimensions,[])
assert.equal(recovered.kind,'lighting')
assert.equal(prev.plan.contract,legacy.contract)
await resume(JSON.parse(JSON.stringify(prev)))
assert.equal(seen.length,3)
console.log('PASS legacy response recovery, field-only patch and checkpoint resume')

const j={accepted:[],prompt:'一块有开关的玻璃',config:{retries:1},version:'0.2.0'}
const calls=[]
const phase=async(role)=>{
  calls.push(role)
  if(role==='全局技术规划')return JSON.stringify(world)
  if(role==='模块拆分')return '{"modules":[{"id":"glass","kind":"physical","goal":"折射"}]}'
  if(role.startsWith('模块技术设计'))return '{"method":"保留边缘","criteria":["折射"],"dimensions":[],"center":[0,0,0],"span":3}'
  if(role.startsWith('局部修复'))return '{"value":[{"object":"glassPart","axis":"y","min":0.5,"max":1.1}]}'
  return '原始美术设计'
}
const run=async state=>{
  const flow=pipeline(fake,state,'',phase,new AbortController().signal)
  await flow.plan()
  return flow.prepare(state.plan.modules[0])
}
assert.equal((await run(j)).dimensions[0].object,'glassPart')
assert.equal(calls.length,7)
assert.equal((await run(JSON.parse(JSON.stringify(j)))).method,'保留边缘')
assert.equal(calls.length,7)
console.log('PASS natural-language input, six design calls, one isolated correction')

if(process.argv.includes('--browser')){
  delete process.env.DSH_THREE_PROVIDER
  delete process.env.DSH_THREE_MODEL
  const modules=[{id:'dust',goal:'移动的光点',kind:'animation'},{id:'control',kind:'interaction',goal:'按键切换标记颜色'}]
  const builds=[]
  let bad=true
  const ctx={agentDefaultModel:{currentSelection:()=>({provider:'mock',model:'test'})},attachments:{saveImage:()=>({id:'fixture'})},llm:{async *stream(q){
    const sys=q.system
    let answer='自由设计'
    if(sys.includes('你是独立视觉验收员')){
      answer={result:'pass',region:'前景',observation:'固定响应'}
      if(bad&&q.messages[0].content[0].text.startsWith('任务与本机位要求：交互点云')){
        bad=false
        answer={result:'fail',region:'左方',observation:'模拟终验缺陷',repair:'移开光点'}
      }
    }else if(sys.includes('需要修正的模块'))answer={id:'dust'}
    else if(sys.includes('只输出一个完整 JavaScript')){
      const {task}=JSON.parse(q.messages[0].content[0].text)
      builds.push(task.id)
      answer=task.id==='dust'?
        'export default function({THREE:T,group}){const p=new T.Points(new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,0),new T.Vector3(0,0.6,0)]),new T.PointsMaterial({color:0xff7766,size:.65}));group.add(p);return t=>p.position.x=Math.sin(t)}':
        'export default function({THREE:T,group}){const m=new T.Mesh(new T.BoxGeometry(.7,.7,.7),new T.MeshStandardMaterial());m.position.x=-.8;group.add(m);const d=window.__THREE_GAME_DIAGNOSTICS__.control;d.on=false;window.addEventListener("keydown",e=>{if(e.key==="a"){d.on=!d.on;m.material.color.set(d.on?0xef4522:0xffffff)}})}'
    }else if(sys.includes('{contract,eye,target}'))answer=world
    else if(sys.includes('依赖组在前'))answer={modules}
    else if(sys.includes('字段 method')){
      const {module}=JSON.parse(q.messages[0].content[0].text)
      answer={center:[0,0,0],span:3,criteria:[module.goal],method:module.goal,...module.id==='dust'?{later:1}:{action:{field:'on',key:'a'}}}
    }else if(sys.includes('keyScale'))answer={exposure:1,keyScale:1,ambientScale:1,reason:'保持原调'}
    yield {type:'text-delta',text:typeof answer==='string'?answer:JSON.stringify(answer)}
    yield {type:'finish',reason:{kind:'stop'}}
  }}}
  const host=new Studio(ctx,path.join(root,'jobs-test'),process.env.DSH_THREE_SKILLS||path.resolve('..'))
  const job=host.start({prompt:'交互点云',config:{tokens:4096,width:420,height:320,retries:1}})
  await host.pending
  assert.equal(job.status,'已通过',job.events.at(-1).msg)
  assert(job.runs.at(-1).times.back_dust)
  assert.deepEqual(builds,['dust','control','dust'])
  assert.equal(job.runs.filter(x=>x.title==='独立 · control').length,1)
  assert.equal(job.runs.filter(x=>x.title==='回装 · control').length,2)
  console.log('PASS final rejection only rebuilt affected module and reused independent control')
  console.log('PASS point-cloud animation and keyboard state checks in Chromium')
}

import {stages} from './workflow.js'
import {portion} from './trace.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {Studio,currentModel,preferences} from './engine.js'
import {fingerprint,read,save,json} from './build.js'

export const name='threejs-studio'
export const inject=['webServer','llm','attachments','agentDefaultModel']
export const route='/threejs-studio'
const page=read(new URL('./panel.html',import.meta.url))
const owner=process.env
const summary=(j,live)=>({id:j.id,title:(j.prompt.match(/(?:^|\s)#\s+([^\n]+)/)?.[1]||j.prompt.split('\n').find(l=>l.trim())||'未命名').trim().slice(0,65),
  phase:j.phase,stages,artifacts:Object.keys(j.artifacts||{}),drafts:Object.keys(j.drafts||{}),
  codes:[...j.accepted,j.candidate,...(j.reserve||[])].filter(m=>m?.code).map(m=>m.id),
  requests:j.requests||[],tokens:j.config.tokens,live:live?.id===j.id?{...live,elapsed:Date.now()-live.since,idle:live.last?Date.now()-live.last:null}:null,
  truncated:j.truncated,current:j.candidate?.id,attempt:j.attempt||0,
  status:j.status,source:j.source,model:j.status==='等待中'?'开工时跟随 DSH':[...(j.selection?[j.selection.provider,j.selection.model,j.selection.reasoningEffort]:[j.config.model])].filter(Boolean).join(' / '),
  modules:j.plan?.modules,locked:j.accepted.map(x=>x.id),events:j.events.slice(-45),
  runs:j.runs.map(r=>({id:r.id,title:r.title,ok:r.ok,counts:r.counts,findings:r.findings,views:r.views.map(({focus,...v})=>v),summary:r.summary})),
  ready:j.status==='已通过'&&!!j.output})

export function handler(ctx,s){
  const settings=path.join(s.root,'settings.json')
  const cfg=()=>fs.existsSync(settings)?preferences(json(settings)):{width:960,height:600,tokens:16384,retries:2}
  return async(req,res)=>{
    const send=(type,data,status=200)=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"})
      res.end(data)
    }
    const reply=o=>send('application/json',JSON.stringify(o))
    try{
      const q=new URL(req.url,'http://local').searchParams
      if(req.method==='GET'){
        if(!q.has('op'))return send('text/html; charset=utf-8',page)
        const op=q.get('op')
        if(op==='count'){
          let pending=0
          for(const job of s.jobs.values())if(['等待中','运行中','已暂停','需处理'].includes(job.status))pending++
          return reply({pending})
        }
        if(op==='jobs')return reply([...s.jobs.values()].reverse().sort((a,b)=>(b.events[0]?.at||'').localeCompare(a.events[0]?.at||'')).map(j=>summary(j,s.live)))
        if(op==='info'){
          let selection,warning
          try{selection=currentModel(ctx)}catch(e){warning=e.message}
          return reply({selection,warning,config:cfg(),imports:fs.readdirSync(path.join(s.root,'imports'),{withFileTypes:true}).filter(d=>d.isDirectory()&&/^[a-zA-Z][a-zA-Z0-9_-]{0,36}$/.test(d.name)).map(d=>d.name)})
        }
        const job=s.jobs.get(q.get('id'));assert(job,'任务不存在')
        if(op==='artifact'){
          const key=q.get('key')
          assert(key,'缺少成果标识')
          if(key.startsWith('code/')){
            const m=[...job.accepted,job.candidate,...(job.reserve||[])].find(m=>m?.id===key.slice(5))
            assert(m?.code,'源码尚未生成')
            return reply({value:m.code})
          }
          const draft=key.startsWith('draft/')
          const store=draft?job.drafts:job.artifacts
          const name=draft?key.slice(6):key
          assert(store&&Object.hasOwn(store,name),'无对应成果')
          return reply({value:store[name]})
        }
        if(op==='trace'){
          const key=q.get('request')
          const entry=key?job.requests?.find(x=>x.id===key):job.requests?.at(-1)
          assert(entry&&/^[a-f0-9-]{36}$/.test(entry.id),'没有这次请求的记录')
          const active=s.trace?.id===entry.id
          const file=s.file(job.id,entry.id+'.stream.json')
          assert(active||fs.existsSync(file),'请求未归档，可能在运行时重启了宿主')
          return reply(portion(active?s.trace:json(file),q))
        }
        if(op==='download'){
          assert(job.status==='已通过'&&job.output,'未通过验收')
          const dir=s.file(job.id,job.output)
          for(const r of job.runs.filter(x=>job.accepted.some(a=>a.solo===x.id||a.join===x.id)||job.output===x.id))
            assert(r.ok&&r.seal===fingerprint(s.file(job.id,r.id)),'证据改变，请重新验收')
          if(job.source)assert(fingerprint(path.join(s.root,'imports',job.source))===json(path.join(dir,'build.json')).inputs,'原项目已改变')
          res.setHeader('Content-Disposition','attachment; filename="scene.html"')
          return send('application/octet-stream',fs.readFileSync(path.join(dir,'index.html')))
        }
        assert(op==='image','无效请求')
        const run=job.runs.find(x=>x.id===q.get('run')),v=run?.views.find(x=>x.file===q.get('file'))
        assert(v,'无对应截图')
        return send('image/png',fs.readFileSync(s.file(job.id,run.id,v.file)))
      }
      assert(req.method==='POST'&&req.headers['x-three-studio']==='1'&&req.headers['content-type']==='application/json','仅接受本页操作')
      assert(req.headers.origin&&new URL(req.headers.origin).host===req.headers.host,'来源不一致，请保留 Host')
      let text=''
      req.setEncoding('utf8')
      for await(const buf of req){text+=buf;assert(text.length<180000,'请求过大')}
      const data=JSON.parse(text)
      if(data.op==='start'){
        currentModel(ctx)
        const j=s.start(data);save(settings,j.config);return reply({id:j.id})
      }
      const j=s.jobs.get(data.id);assert(j,'任务不存在')
      if(data.op==='pause')s.pause(j)
      else if(data.op==='resume')s.resume(j,data.tokens)
      else throw Error('未知操作')
      reply({ok:true})
    }catch(e){send('application/json',JSON.stringify({error:e.message}),400)}
  }
}
export function apply(ctx){
  const home=owner.DSH_HOME||path.join(os.homedir(),'.dsh')
  const studio=new Studio(ctx,owner.DSH_THREE_ROOT||path.join(home,'threejs-studio'),owner.DSH_THREE_SKILLS||path.join(home,'skills'))
  ctx.effect(()=>{
    const off=ctx.webServer.register({kind:'exact',path:route,auth:'required',handler:handler(ctx,studio)})
    return async()=>{off();await studio.close()}
  })
}

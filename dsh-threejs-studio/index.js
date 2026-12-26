import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
export const name='threejs-studio'
export const inject=['webServer']
export const route='/threejs-studio'
const page=fs.readFileSync(new URL('./panel.html',import.meta.url))
const valid=/^[a-f0-9-]{36}$/
function file(p,limit){
  const stat=fs.lstatSync(p)
  if(!stat.isFile()||stat.size>limit)throw Error('无效文件')
  return fs.readFileSync(p)
}
function list(root){
  if(!fs.existsSync(root))return []
  if(!fs.lstatSync(root).isDirectory())throw Error('无效目录')
  return fs.readdirSync(root).flatMap(f=>{
    const id=f.slice(0,-5)
    if(!f.endsWith('.json')||!valid.test(id))return []
    try{
      const s=JSON.parse(file(path.join(root,f),2097152))
      if(s.uuid===id&&Array.isArray(s.modules)&&s.final&&Array.isArray(s.events))return [s]
    }catch{}
    return []
  }).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))
}
export function handler(root){
  return (req,res)=>{
    function send(type,body,status=200){
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"})
      res.end(body)
    }
    try{
      if(req.method!=='GET')return send('text/plain','只读',405)
      const q=new URL(req.url,'http://localhost').searchParams,op=q.get('op')
      if(!op)return send('text/html; charset=utf-8',page)
      const jobs=list(root)
      if(op==='count')return send('application/json',JSON.stringify({pending:jobs.filter(s=>s.status!=='已完成').length}))
      if(op==='jobs')return send('application/json',JSON.stringify(jobs))
      const job=jobs.find(s=>s.uuid===q.get('id')), key=q.get('key')
      const rounds=job?[...job.modules,job.final].flatMap(m=>[m,...(m.history||[])]):[]
      if(job&&op==='text'&&/^[a-z0-9_-]+-(enhanced-prompt\.md|model\.js)\.txt$/.test(key)&&rounds.some(m=>m.files?.includes(key))){
        const folder=path.join(root,job.uuid)
        if(fs.lstatSync(folder).isDirectory())return send('text/plain; charset=utf-8',file(path.join(folder,key),16777216))
      }
      if(job&&op==='image'&&/^[a-zA-Z0-9_-]+\.png$/.test(key)&&rounds.some(m=>m.views?.includes(key))){
        const folder=path.join(root,job.uuid)
        if(fs.lstatSync(folder).isDirectory())return send('image/png',file(path.join(folder,key),67108864))
      }
    }catch{}
    send('text/plain','不可用',404)
  }
}
export function apply(ctx){
  const home=process.env.DSH_HOME||path.join(os.homedir(),'.dsh')
  const root=path.join(process.env.DSH_THREE_ROOT||path.join(home,'threejs-studio'),'native')
  ctx.effect(()=>ctx.webServer.register({kind:'exact',path:route,auth:'required',handler:handler(root)}))
}

#!/usr/bin/env node
'use strict'
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const assert=require('node:assert/strict'), {randomUUID}=require('node:crypto')
const {spawnSync}=require('node:child_process')
const reviewer=path.resolve(__dirname,'../threejs-visual-reviewer')
const {verify,digest}=require(reviewer+'/scripts/evidence.cjs')
const [op,id,...args]=process.argv.slice(2)
const note=args.join(' ').trim()
const home=process.env.DSH_HOME||path.join(os.homedir(),'.dsh')
const feed=path.join(process.env.DSH_THREE_ROOT||path.join(home,'threejs-studio'),'native')
const state='.director.json', lock='.director.lock'
const read=p=>{assert(fs.lstatSync(p).isFile(),p);return fs.readFileSync(p,'utf8')}
const json=p=>JSON.parse(read(p))
const hash=p=>digest(read(p))
const text=s=>typeof s==='string'&&s.trim().length>0
function save(p,v){
  const tmp=p+'.'+randomUUID()
  fs.writeFileSync(tmp,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600})
  fs.renameSync(tmp,p)
}
function locked(fn){
  let i=0
  while(true){
    try{fs.mkdirSync(lock);break}catch(e){
      if(e.code!=='EEXIST'||++i>600)throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50)
    }
  }
  try{return fn()}finally{fs.rmdirSync(lock)}
}
function publish(s){
  save(state,s)
  if(process.env.DSH_THREE_PRIVATE==='1')return
  try{
    fs.mkdirSync(feed,{recursive:true,mode:0o700})
    save(path.join(feed,s.uuid+'.json'),s)
  }catch(e){console.error('监控同步失败，项目状态已保存',e.message)}
}
function log(s,who,msg){
  s.updated=new Date().toISOString()
  s.events=[{at:s.updated,who,msg:msg.slice(0,500)},...s.events].slice(0,100)
  publish(s)
}
function init(){
  assert(!fs.existsSync(state),'请使用独立作品目录，已有任务使用 status')
  const p=json('scene-contract.json')
  assert(text(p.title)&&text(p.style)&&text(p.space)&&Array.isArray(p.modules)&&p.modules.length,'需 title/style/space 和 modules')
  const seen=new Set(['final'])
  const modules=p.modules.map(m=>{
    assert(text(m.id)&&/^[a-z][a-z0-9_-]{0,47}$/.test(m.id)&&!seen.has(m.id)&&text(m.name)&&text(m.interface)&&text(m.check),'模块声明缺失或重复')
    seen.add(m.id)
    return {id:m.id,name:m.name,status:'待委派',round:0}
  })
  const instructions=read(path.join(__dirname,'SKILL.md')).split('## 3　模块命令与文件约定')[1].split('## 4　')[0]
  for(const m of p.modules)assert(!fs.existsSync('modules/'+m.id+'/TASK.md'),'已有模块任务书，请在新目录初始化')
  for(const m of p.modules){
    const folder='modules/'+m.id
    fs.mkdirSync(folder,{recursive:true})
    const task=['THREE_ASSET · '+m.name,'仅负责当前模块，禁止二次委派。先用 skill 加载 threejs-prompt-enhancer，制作后用 skill 加载 threejs-visual-reviewer。','工作目录 '+process.cwd(),'D = '+__filename,'M = '+m.id,'公共风格 '+p.style,'空间基准 '+p.space,'局部任务 '+(m.brief||m.name),'接口 '+m.interface,'检查 '+m.check,instructions]
    fs.writeFileSync(folder+'/TASK.md',task.join('\n\n'),{flag:'wx'})
  }
  fs.mkdirSync('dist',{recursive:true})
  log({uuid:randomUUID(),title:p.title,contract:hash('scene-contract.json'),modules,events:[],status:'制作中',final:{id:'final',status:'待整合',round:0}},'main','规划完成')
}
const dir=m=>m.id==='final'?'dist':'modules/'+m.id
const html=m=>dir(m)+(m.id==='final'?'/index.html':'/preview.html')
function render(list,template){
  const marker='/*@threejs-assets*/'
  const src=read(template)
  assert(src.split(marker).length===2,'模板必须有且仅有一个 /*@threejs-assets*/')
  const code=list.map(m=>{
    const body=read(dir(m)+'/model.js')
    assert(text(body)&&!/<\/script/i.test(body),'模型为空或含闭合 script')
    return 'parts['+JSON.stringify(m.id)+']=(()=>{\n'+body+'\n})();'
  }).join('\n')
  return src.replace(marker,()=>`const parts=Object.create(null);
${code}
function mountAssets(ctx){
  const outputs=Object.create(null);
  for(const key of Object.keys(parts)){
    if(typeof parts[key]!=="function")throw Error("缺少工厂 "+key);
    outputs[key]=parts[key](ctx,key);
  }
  window.__threeMounted=Object.keys(outputs);
  return outputs
}`)
}
function expected(s,m){
  if(m===s.final)return render(s.modules,'integration.tpl.html')
  return render([m],dir(m)+'/preview.tpl.html')
}
function check(s,m){
  assert(m.status==='已通过',m.id+' 尚未通过')
  assert(hash(html(m))===m.page&&digest(expected(s,m))===m.page,m.id+' 源码或成品已变化')
  assert(hash(dir(m)+'/runs/'+m.round+'/manifest.json')===m.manifest,'证据已变化')
  assert(hash(dir(m)+'/runs/'+m.round+'/verdict.json')===m.verdict,'评审记录已变化')
  if(m!==s.final)assert(hash(dir(m)+'/enhanced-prompt.md')===m.prompt,'提示词已变化')
}
function all(s){for(const m of s.modules)check(s,m)}
function get(){
  const s=json(state)
  assert(s.contract===hash('scene-contract.json'),'公共约定已变化，请恢复或另开版本')
  return s
}
function act(){
  if(op==='init')return init()
  const s=get()
  if(op==='status'||op==='verify'){
    if(op==='verify'){
      all(s);check(s,s.final)
      for(const m of [...s.modules,s.final])verify(dir(m)+'/runs/'+m.round)
    }
    publish(s); console.log(JSON.stringify(s,null,2));return
  }
  const final=id==='final',m=final?s.final:s.modules.find(x=>x.id===id)
  assert(m,'模块不存在')
  const d=dir(m)
  if(op==='rework'||op==='recover'){
    if(op==='recover')assert(m.status==='截图中'&&(final||s.final.status!=='截图中'))
    assert(text(note)&&(op==='recover'||(m.status!=='截图中'&&s.final.status!=='截图中')),'需返工说明，截图期间请等待')
    m.status='待返工'
    delete m.summary
    if(!final){
      s.final.status='待整合'
      delete s.final.summary
    }
    s.status='需处理';return log(s,id,note)
  }
  if(final)all(s)
  if(op==='start'){
    assert(['待委派','待返工','待整合'].includes(m.status)&&note,'需要负责人或先 rework')
    delete m.summary;delete m.views;delete m.files;m.agent=note;m.status=final?'整合中':'设计中';s.status=final?'整合中':'制作中'
    return log(s,id,m.status+' · '+note)
  }
  if(op==='model'){
    assert(!final&&m.status==='设计中'&&text(read(d+'/enhanced-prompt.md')))
    m.prompt=hash(d+'/enhanced-prompt.md');m.status='建模中';return log(s,id,m.status)
  }
  if(op==='review'){
    assert(m.status===(final?'整合中':'建模中'),'请先 start 并完成设计')
    if(!final)assert(m.prompt===hash(d+'/enhanced-prompt.md'),'增强稿已改，先 rework')
    const plan=d+'/plan.json',views=json(plan)
    assert(Array.isArray(views)&&views.length>=2,'至少提供两张对照图')
    assert(new Set(views.map(({id,...v})=>JSON.stringify(v))).size>1,'机位或测试条件必须不同')
    save(html(m),expected(s,m));m.page=hash(html(m))
    m.round++;m.status='截图中';log(s,id,'第 '+m.round+' 轮截图')
    return {assets:(final?s.modules:[m]).map(x=>x.id).join(','),plan,page:html(m),round:m.round,out:d+'/runs/'+m.round}
  }
  if(op==='accept'){
    assert(m.status==='待看图'&&hash(html(m))===m.page&&digest(expected(s,m))===m.page,'未通过截图或源码已变')
    if(!final)assert(m.prompt===hash(d+'/enhanced-prompt.md'))
    const run=d+'/runs/'+m.round
    const {manifest,reports}=verify(run)
    assert(manifest.htmlHash===m.page&&hash(run+'/manifest.json')===m.manifest,'截图不对应成品')
    const v=json(run+'/verdict.json')
    assert(v.pass===true&&text(v.summary)&&[...reports.keys()].every(k=>Object.hasOwn(v.views||{},k)&&text(v.views[k])),'需逐图判断')
    if(final)for(const x of s.modules){
      assert(Object.hasOwn(v.comparison||{},x.id)&&text(v.comparison[x.id]),'缺回装对照 '+x.id)
      verify(dir(x)+'/runs/'+x.round)
    }
    m.verdict=hash(run+'/verdict.json');m.summary=v.summary.slice(0,500);m.status='已通过'
    if(m.history?.length)m.history.at(-1).summary=m.summary
    s.status=final?'已完成':s.modules.every(x=>x.status==='已通过')?'待整合':'制作中'
    return log(s,id,m.summary)
  }
  throw Error('支持 init/status/start/model/review/accept/rework/verify')
}
try{
  const job=locked(act)
  if(job){
    const r=spawnSync(process.execPath,[reviewer+'/scripts/review.cjs','--assets',job.assets,'--html',job.page,'--plan',job.plan,'--out',job.out],{stdio:'inherit'})
    locked(()=>{
      const s=get(),m=id==='final'?s.final:s.modules.find(x=>x.id===id)
      assert(m.round===job.round&&m.status==='截图中')
      try{
        assert(r.status===0,'截图失败，检查浏览器日志')
        const {manifest}=verify(job.out)
        assert(manifest.htmlHash===m.page&&hash(job.page)===m.page,'页面已变')
        m.manifest=hash(job.out+'/manifest.json')
        if(process.env.DSH_THREE_PRIVATE!=='1')try{
          const preview=path.join(feed,s.uuid)
          fs.mkdirSync(preview,{recursive:true,mode:0o700})
          assert(fs.lstatSync(preview).isDirectory())
          if(process.env.DSH_THREE_DETAILS==='1'&&m!==s.final){
            m.files=['enhanced-prompt.md','model.js'].map(file=>{
              const key=m.id+'-'+m.round+'-'+file+'.txt'
              save(path.join(preview,key),read(dir(m)+'/'+file))
              return key
            })
          }
          m.views=manifest.captures.map(({spec})=>{
            const key=m.id+'-'+m.round+'-'+spec.id+'.png'
            fs.copyFileSync(job.out+'/'+spec.id+'.png',path.join(preview,key),fs.constants.COPYFILE_EXCL)
            return key
          })
        }catch(e){console.error('未同步预览',e.message)}
        m.history=[...(m.history||[]),{round:m.round,views:m.views,files:m.files}].slice(-20)
        m.status='待看图';log(s,id,job.out)
      }catch(e){m.status='待返工';s.status='需处理';log(s,id,e.message);throw e}
    })
  }
}catch(e){console.error(e.message);process.exitCode=1}

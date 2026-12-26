import {build} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
export const sha=b=>createHash('sha256').update(b).digest('hex')
export const read=f=>fs.readFileSync(f,'utf8')
export const json=f=>JSON.parse(read(f))
export function save(file,data){
  const next=file+'.part'
  fs.writeFileSync(next,JSON.stringify(data,null,2),{mode:0o600})
  fs.renameSync(next,file)
}
const threeRoot=path.dirname(path.dirname(createRequire(import.meta.url).resolve('three')))
const inside=(root,f)=>f.startsWith(root+path.sep)
export function fingerprint(root){
  const files={}
  function walk(base){
    for(const d of fs.readdirSync(base,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      if(['node_modules','.git','dist','review-runs'].includes(d.name))continue
      const f=path.join(base,d.name)
      assert(!d.isSymbolicLink(),'禁止链接文件')
      if(d.isDirectory())walk(f)
      else if(d.isFile())files[path.relative(root,f)]=sha(fs.readFileSync(f))
    }
  }
  walk(root)
  return sha(JSON.stringify(files))
}
// Only the fixed entry point and local JS modules are bundled. No project build scripts.
export async function pack(root,out){
  const before=fingerprint(root)
  const files={}
  const template=read(path.join(root,'template.html'))
  assert(template.split('/*__BUNDLE__*/').length===2,'template.html 必须只含一个内联占位')
  const result=await build({absWorkingDir:root,entryPoints:['src/main.js'],bundle:true,
    write:false,format:'iife',target:'es2020',minify:true,legalComments:'none',metafile:true,logLevel:'silent',
    plugins:[{name:'local-only',setup(b){
      b.onResolve({filter:/.*/},a=>{
        let f
        if(a.path==='three')f=path.join(threeRoot,'build/three.module.js')
        else if(a.path.startsWith('three/examples/jsm/'))f=path.join(threeRoot,a.path.slice(6))
        else if(a.path.startsWith('three/addons/'))f=path.join(threeRoot,'examples/jsm',a.path.slice(13))
        else {
          assert(a.kind==='entry-point'||a.path.startsWith('./')||a.path.startsWith('../'),'仅允许相对 JS、three 和 three/addons/')
          f=path.resolve(a.resolveDir,a.path)
        }
        assert(/\.[cm]?js$/.test(f)&&fs.realpathSync(f)===f&&(inside(path.join(root,'src'),f)||inside(threeRoot,f)),'越界或不支持的源码')
        return {path:f}
      })
      b.onLoad({filter:/.*/},a=>{
        const bytes=fs.readFileSync(a.path)
        files[inside(root,a.path)?path.relative(root,a.path):'three/'+path.relative(threeRoot,a.path)]=sha(bytes)
        return {contents:bytes,loader:'js',resolveDir:path.dirname(a.path)}
      })
    }}]})
  assert.equal(before,fingerprint(root),'构建期间输入变动')
  const bundle=result.outputFiles[0].text
  const html=template.replace('/*__BUNDLE__*/',()=>bundle)
  fs.writeFileSync(path.join(out,'index.html'),html)
  save(path.join(out,'build.json'),{files,template:sha(template),bundle:sha(bundle),html:sha(html),inputs:before,
    contributions:Object.values(result.metafile.outputs)[0].inputs})
  return {html:sha(html),inputs:before}
}

export function compose(root,plan,modules,solo){
  const dir=path.join(root,'src')
  fs.mkdirSync(dir,{recursive:true})
  for(const m of modules)fs.writeFileSync(path.join(dir,m.id+'.js'),m.code)
  fs.writeFileSync(path.join(root,'template.html'),'<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;overflow:hidden}canvas{display:block}</style><body><script>/*__BUNDLE__*/</script></body></html>')
  const cfg={solo,eye:plan.polish?.eye??plan.eye,target:plan.polish?.target??plan.target,polish:plan.polish,
    modules:modules.map(({id,center,span,kind})=>({id,center,span,kind}))}
  const source=modules.map((m,i)=>'import f'+i+' from "./'+m.id+'.js"').join('\n')+
    '\nimport * as T from "three"\nimport {OrbitControls} from "three/addons/controls/OrbitControls.js";\n'+
    '('+runtime.toString()+')(T,OrbitControls,'+JSON.stringify(cfg)+',['+modules.map((_,i)=>'f'+i)+']);'
  fs.writeFileSync(path.join(dir,'main.js'),source)
}
// Browser-only runtime. The accepted factory is reused without passing the solo flag to it.
function runtime(T,Controls,cfg,factories){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,innerWidth/innerHeight,.02,20000)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(innerWidth,innerHeight)
  renderer.setPixelRatio(devicePixelRatio)
  renderer.shadowMap.enabled=true
  renderer.toneMapping=T.ACESFilmicToneMapping
  document.body.append(renderer.domElement)
  const controls=new Controls(camera,renderer.domElement)
  scene.background=new T.Color(0x354156)
  const key=new T.DirectionalLight(0xffefdb,2.1)
  key.position.set(10,18,9);key.castShadow=true
  const ambient=new T.HemisphereLight(0xffffff,0x9e9aa9,1.25)
  scene.add(key,ambient)
  const registry=new Map(),updates=[]
  window.__THREE_GAME_DIAGNOSTICS__=Object.create(null)
  cfg.modules.forEach(({id},i)=>{
    window.__THREE_GAME_DIAGNOSTICS__[id]={}
    const group=new T.Group()
    group.name=id;registry.set(id,group);scene.add(group)
    const update=factories[i]({THREE:T,scene,group,registry,camera,renderer,key,ambient,controls})
    if(typeof update==='function')updates.push(update)
  })
  if(cfg.solo&&cfg.modules[0].kind==='lighting'){
    const {center,span}=cfg.modules[0]
    for(const [side,roughness] of [[-1,.18],[1,.85]]){
      const probe=new T.Mesh(new T.SphereGeometry(span*.18,48,32),new T.MeshStandardMaterial({color:0xbababa,roughness}))
      probe.position.set(...center).add(new T.Vector3(side*.16,0,-side*.16).multiplyScalar(span))
      scene.add(probe)
    }
  }
  if(cfg.polish){
    if(cfg.polish.keyColor)key.color.set(cfg.polish.keyColor)
    if(cfg.polish.skyColor)ambient.color.set(cfg.polish.skyColor)
    if(cfg.polish.groundColor)ambient.groundColor.set(cfg.polish.groundColor)
    renderer.toneMappingExposure*=cfg.polish.exposure
    key.intensity*=cfg.polish.keyScale
    ambient.intensity*=cfg.polish.ambientScale
  }
  let paused=false,time=0,offset=performance.now()
  function pose(name){
    const item=cfg.modules.find(x=>name==='front_'+x.id||name==='back_'+x.id)
    if(item){
      const aim=new T.Vector3(...item.center)
      const dir=name.startsWith('front_')?[1,.45,1]:[-1,.2,-.8]
      camera.position.copy(aim).addScaledVector(new T.Vector3(...dir).normalize(),item.span*1.65)
      controls.target.copy(aim)
    }else{camera.position.fromArray(cfg.eye);controls.target.fromArray(cfg.target)}
    controls.update()
  }
  function render(t){
    time=t
    for(const update of updates)update(t)
    controls.update();renderer.render(scene,camera)
  }
  pose(cfg.solo?'front_'+cfg.modules[0].id:'main')
  render(0)
  function tick(now){if(!paused)render((now-offset)/1000);requestAnimationFrame(tick)}
  requestAnimationFrame(tick)
  window.__THREE_AUDIT__={THREE:T,scene,camera,renderer,seek:render}
  window.__THREE_GAME_TEST_HOOKS__={
    setState(state){pose(state);return {state}},
    setPausedForScreenshot(v){paused=v;offset=performance.now()-time*1000},
    seek(t){render(t);return {time:t}}
  }
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);render(time)})
}

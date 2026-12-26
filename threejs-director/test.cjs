const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'director-'))
function cmd(expected,...args){
  const r=spawnSync(process.execPath,[__dirname+'/director.cjs',...args],{cwd:root,env:{...process.env,DSH_THREE_ROOT:root+'/monitor',DSH_THREE_DETAILS:'1'},encoding:'utf8'})
  assert.equal(r.status,expected,args.join(' ')+': '+r.stdout+r.stderr)
}
const ok=(...a)=>cmd(0,...a),fail=(...a)=>cmd(1,...a)
function put(p,v){fs.writeFileSync(path.join(root,p),typeof v==='string'?v:JSON.stringify(v))}
const tpl='<body style="background:white"><canvas></canvas><script>/*@threejs-assets*/\nmountAssets(document.querySelector("canvas").getContext("2d"))</script>'
const model='return ctx=>ctx.fillRect(20,20,90,60)'
const plan=[{id:'a',viewport:{width:360,height:200}},{id:'b',viewport:{width:310,height:250}}]
const v={pass:true,summary:'mock',views:{a:'mock',b:'mock'}}
try{
 put('scene-contract.json',{title:'test',style:'abstract',space:'unit',modules:[{id:'form',name:'shape',interface:'canvas',check:'silhouette'}]})
 ok('init');fail('init');fail('start','final','main')
 const b='modules/form/'
 ok('start','form','artist');fail('model','form')
 put(b+'enhanced-prompt.md','shape');ok('model','form')
 put(b+'model.js',model);put(b+'plan.json',plan);put(b+'preview.tpl.html',tpl)
 ok('review','form');fail('accept','form')
 put(b+'runs/1/verdict.json',v);ok('accept','form')
 put(b+'model.js',model+' ');fail('start','final','main');put(b+'model.js',model)
 ok('start','final','main');put('dist/plan.json',plan)
 put('integration.tpl.html',tpl.replace('mountAssets','parts.form'));fail('review','final')
 ok('start','final','main');put('integration.tpl.html',tpl);ok('review','final')
 put('dist/runs/2/verdict.json',v);fail('accept','final')
 put('dist/runs/2/verdict.json',{...v,comparison:{form:'mock'}});ok('accept','final')
 ok('verify')
 const img=b+'runs/1/a.png',bytes=fs.readFileSync(root+'/'+img)
 put(img,'corrupt');fail('verify');fs.writeFileSync(root+'/'+img,bytes)
 ok('rework','form','retry');fail('verify')
 console.log('PASS director, missing work, source drift, runtime mount, comparison, tamper and rework')
}finally{fs.rmSync(root,{recursive:true,force:true})}

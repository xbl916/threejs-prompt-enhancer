// Check the link between an explicit visual judgment and the verified captures.
// No image model, inference endpoint or automatic aesthetic scoring.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {verify}=require('./evidence.cjs');
function audit(dir,init=false){
  const {manifest,reports}=verify(dir);
  const file=path.join(dir,'art.json');
  const entries=[...reports].map(([id,r])=>({id,hash:r.hashes['.png'],focus:'',region:'',observation:'',result:'unseen',repair:''}));
  if(init){
    fs.writeFileSync(file,JSON.stringify({runId:manifest.runId,entries},null,2)+'\n',{flag:'wx'});
    return {file,pending:entries.length};
  }
  const a=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(a.runId,manifest.runId,'wrong run');
  assert(Array.isArray(a.entries)&&a.entries.length===entries.length,'missing or extra capture');
  const seen=new Set(),issues=[],pending=[];
  const filled=x=>typeof x==='string'&&x.trim().length>0;
  for(const e of a.entries){
    assert(reports.has(e.id)&&!seen.has(e.id),'unknown or duplicate capture');
    seen.add(e.id);
    assert.equal(e.hash,reports.get(e.id).hashes['.png'],'wrong screenshot');
    assert(['pass','fail','unseen'].includes(e.result),'unknown verdict');
    if(e.result==='unseen'){pending.push(e.id);continue}
    assert([e.focus,e.region,e.observation].every(filled),'missing observation for '+e.id);
    if(e.result==='fail'){
      assert(filled(e.repair),'missing repair for '+e.id);
      issues.push(e.id);
    }
  }
  return {issues,pending,scope:'仅核对记录与截图的对应关系，不判断审美或看图真实性'};
}
module.exports={audit};
if(require.main===module){
  try{
    const [, ,mode,dir]=process.argv;
    assert(dir&&['init','check'].includes(mode),'node scripts/art.cjs init|check OUT');
    const r=audit(dir,mode==='init');
    console.log(JSON.stringify(r));
    if(mode==='check'&&(r.issues.length||r.pending.length))process.exitCode=2;
  }catch(e){console.error(e.message);process.exitCode=1}
}

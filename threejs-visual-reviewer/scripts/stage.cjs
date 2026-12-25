'use strict';
// One stage binds one local, self-contained HTML to both browser reports.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest,verify,valid}=require('./evidence.cjs');
const {audit}=require('./art.cjs');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const filled=s=>typeof s==='string'&&s.trim()&&!s.includes('[[TODO]]');
function check(html,dir,policy={}){
  const hash=digest(fs.readFileSync(html)),blocks=[],warnings=[];
  const images=path.join(dir,'images'),reports=path.join(dir,'audit','audit.json');
  const files=[hash];
  let ids=[];
  try{
    const {manifest,reports}=verify(images);
    assert.equal(manifest.htmlHash,hash,'截图与 HTML 不符');
    ids=[...reports.keys()];
    files.push(manifest);
    for(const id of policy.views||[])assert(valid(id)&&reports.has(id),'缺机位 '+id);
    const art=audit(images);
    files.push(read(path.join(images,'art.json')));
    if(art.issues.length)blocks.push('视觉失败 '+art.issues.join(','));
    if(art.pending.length)blocks.push('待看图 '+art.pending.join(','));
  }catch(e){blocks.push('截图或读图记录 '+e.message)}
  if(!policy.skip){
    try{
      const r=read(reports);
      assert.equal(r.version,1);
      assert.equal(r.htmlHash,hash,'几何报告与 HTML 不符');
      assert.equal(r.profile,policy.profile||'generic','检查模式不符');
      if(policy.rules)assert.deepEqual(r.config,policy.rules,'检查规则不符');
      assert(Array.isArray(r.meshes)&&r.meshes.length,'场景中没有可检查网格');
      assert(Array.isArray(r.findings)&&Array.isArray(r.errors)&&!r.errors.length,'场景检查执行异常');
      const failed=new Set();
      for(const f of r.findings){
        assert(['PASS','FAIL','WARN','UNKNOWN'].includes(f.status)&&filled(f.code),'检查项格式错误');
        if(f.status==='WARN')warnings.push(f.code);
        if(['FAIL','UNKNOWN'].includes(f.status))failed.add(f.code);
      }
      if(r.exit!==0||failed.size)blocks.push('场景检查未通过 '+[...failed].join(','));
      if(!r.findings.length)warnings.push('无显式检查结果，需补充视觉依据');
      files.push(r);
    }catch(e){blocks.push('几何报告 '+e.message)}
  }else warnings.push('未测几何 '+policy.skip);
  if(policy.goal){
    try{
      const note=read(path.join(dir,'decision.json'));
      assert.equal(note.goal,policy.goal,'验收目标不匹配');
      assert(filled(note.observation)&&filled(note.preserve),'缺少本阶段验收依据或保留项');
      assert(note.result==='pass','本阶段未通过');
      if(warnings.length)assert(filled(note.limits),'需解释警告、替代证据及未测范围');
      files.push(note);
    }catch(e){blocks.push('阶段记录 '+e.message)}
  }
  return {ok:!blocks.length,ids,blocks,warnings:[...new Set(warnings)],digest:digest(JSON.stringify(files))};
}
module.exports={check,filled};
if(require.main===module){
  try{
    const [html,dir,profile='generic']=process.argv.slice(2);
    assert(html&&dir&&['generic','train'].includes(profile),'node stage.cjs HTML RUN [generic|train]');
    const result=check(html,dir,{profile});
    console.log(JSON.stringify(result,null,2));
    if(!result.ok)process.exitCode=2;
  }catch(e){console.error(e.message);process.exitCode=1}
}

// Bind one explicit design comparison to two verified screenshots.
// Evidence checks only. No automatic similarity or originality score.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {verify} = require('./evidence.cjs');

function capture(dir,id) {
  const {manifest,reports} = verify(dir);
  const report = reports.get(id);
  assert(report,'unknown capture '+id);
  return {runId:manifest.runId,id,hash:report.hashes['.png'],viewport:report.spec.viewport};
}

function compare(mode,file,leftDir,leftId,rightDir,rightId) {
  const left = capture(leftDir,leftId), right = capture(rightDir,rightId);
  assert(left.runId!==right.runId || left.id!==right.id,'same capture');
  const identical = left.hash===right.hash;
  const scope = '仅核对截图和对照记录，不自动判断设计质量。';
  if(mode==='init') {
    const template = {left,right,keep:'',target:'',conditions:'',leftFact:'',rightFact:'',
      changed:[],result:'unseen',reason:'',repair:''};
    fs.writeFileSync(file,JSON.stringify(template,null,2)+'\n',{flag:'wx'});
    return {file,identical,scope};
  }
  assert.equal(mode,'check');
  const d = JSON.parse(fs.readFileSync(file,'utf8'));
  assert.deepEqual(d.left,left,'left evidence mismatch');
  assert.deepEqual(d.right,right,'right evidence mismatch');
  assert(['unseen','pass','fail'].includes(d.result),'invalid verdict');
  if(d.result==='unseen') return {result:d.result,identical,scope};
  const filled = s=>typeof s==='string' && s.trim().length>0;
  assert([d.keep,d.conditions,d.leftFact,d.rightFact,d.reason].every(filled),'missing evidence');
  const axes = ['structure','layout','motion','surface','lighting','camera','other'];
  assert(axes.includes(d.target) && Array.isArray(d.changed) &&
    d.changed.every(x=>axes.includes(x)),'invalid design axis');
  if(d.result==='pass') {
    assert(!identical,'identical PNG cannot prove a visible change');
    assert(d.changed.includes(d.target),'target change not observed');
  } else assert(filled(d.repair),'missing repair');
  return {result:d.result,identical,scope};
}
module.exports={compare};
if(require.main===module) {
  try {
    const args=process.argv.slice(2);
    assert(args.length===6 && ['init','check'].includes(args[0]),
      'node design.cjs init|check FILE OUT_A ID_A OUT_B ID_B');
    const r=compare(...args);
    console.log(JSON.stringify(r));
    if(r.result && r.result!=='pass') process.exitCode=2;
  } catch(e) { console.error(e.message); process.exitCode=1; }
}

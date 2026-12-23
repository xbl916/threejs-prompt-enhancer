// Node port of the explicit-manifest checks in check_evidence.py. See LICENSE.upstream.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {PNG}=require('pngjs');
const digest=data=>createHash('sha256').update(data).digest('hex');
const valid=id=>typeof id==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(id);
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function verify(dir) {
  const manifest=json(path.join(dir,'manifest.json'));
  assert(manifest.version===1 && valid(manifest.runId),'bad manifest');
  assert(Array.isArray(manifest.captures) && manifest.captures.length,'empty manifest');
  assert.equal(digest(JSON.stringify(manifest.captures.map(c=>c.spec))),manifest.planHash,'plan mismatch');
  const seen=new Set();
  const reports=new Map();
  for (const entry of manifest.captures) {
    const {spec}=entry,id=spec.id;
    assert(valid(id) && !seen.has(id),'invalid or duplicate capture');
    seen.add(id);
    const read=(suffix,hash)=>{
      const file=path.join(dir,id+suffix);
      assert(fs.lstatSync(file).isFile(),'invalid artifact '+file);
      const bytes=fs.readFileSync(file);
      assert.equal(digest(bytes),hash,'artifact changed: '+file);
      return bytes;
    };
    const report=JSON.parse(read('.json',entry.hash));
    assert.equal(report.runId,manifest.runId);
    assert.deepEqual(report.spec,spec);
    assert.equal(report.state,spec.state??null);
    assert.equal(report.time,spec.time??null);
    assert(report.ok===true && report.errors.length===0 && report.metrics && report.nonblank, id+' failed');
    for (const suffix of ['.png','.canvas.png',...(report.diff?['.diff.png']:[])]) {
      const png=PNG.sync.read(read(suffix,report.hashes[suffix]));
      const size=suffix==='.canvas.png'?report.canvas:spec.viewport;
      assert(png.width===size.width && png.height===size.height,'image size mismatch: '+id);
    }
    if (report.diff) assert(report.diff.ok && report.diff.ratio<=report.diff.limit);
    if (spec.steps?.length) assert(report.log.length===spec.steps.length+1);
    reports.set(id,report);
  }
  return {manifest,reports};
}
module.exports={digest,valid,verify};

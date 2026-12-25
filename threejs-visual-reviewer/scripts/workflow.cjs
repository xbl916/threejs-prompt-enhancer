'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto');
const {valid,digest}=require('./evidence.cjs'),{audit}=require('./art.cjs');
const {check,filled}=require('./stage.cjs');
const read=f=>fs.readFileSync(f,'utf8'),json=f=>JSON.parse(read(f));
const save=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,2)+'\n',{flag:'wx'});
const ids=a=>Array.isArray(a)&&a.every(valid)&&new Set(a).size===a.length;
function validate(p){
  assert(filled(p.master)&&filled(p.contract)&&Array.isArray(p.modules)&&p.modules.length,'缺少 master、contract 或 modules');
  const seen=new Set();
  function policy(x){
    assert(x&&filled(x.goal)&&ids(x.views)&&x.views.length,'必须指定验收目标和截图 id');
    assert(Object.keys(x).every(k=>['goal','views','skip','rules'].includes(k)),'未知阶段选项');
    if(x.skip!==undefined)assert(filled(x.skip)&&!x.rules,'需给出不适用原因，不能同时指定规则');
    if(x.rules!==undefined)require('./scene-inspector.cjs').validate(x.rules);
  }
  for(const m of p.modules){
    assert(valid(m.id)&&!seen.has(m.id)&&m.id!=='final'&&filled(m.brief),'模块 ID 重复、保留或缺少任务');
    assert(ids(m.needs??[])&&(m.needs??[]).every(id=>seen.has(id)),'依赖必须在前，禁止循环或缺失');
    policy(m.solo);policy(m.join);seen.add(m.id);
  }
  policy(p.final);
}
function main([op,root,...args]){
  assert(root,'workflow.cjs init|status|capture|accept|verify ROOT ...');
  const f=(...a)=>path.join(root,...a);
  if(op==='init'){
    const p=json(args[0]);validate(p);
    fs.mkdirSync(root);
    save(f('plan.json'),p);
    for(const m of p.modules){
      fs.mkdirSync(f(m.id));
      fs.writeFileSync(f(m.id,'PROMPT.md'),['# '+m.id,m.brief,p.master,p.contract,
        '独立验收 '+m.solo.goal,'回装验收 '+m.join.goal,
        ...['设计取舍与保留项','局部结构与构造方法','材质、行为或数据来源','接口、失败征兆与复拍方法'].map(k=>'## '+k+'\n[[TODO]]')].join('\n\n')+'\n',{flag:'wx'});
    }
    fs.mkdirSync(f('runs'));save(f('state.json'),{plan:digest(read(f('plan.json'))),locks:{}});
    return {next:'补全模块 PROMPT.md，编写正式 source.js 与独立预览'};
  }
  const stateFile=f('state.json'),before=read(stateFile),state=JSON.parse(before),p=json(f('plan.json'));
  validate(p);assert.equal(state.plan,digest(read(f('plan.json'))),'计划已变动，请用新目录重新建档');
  const steps=new Map(),locks=state.locks;
  for(const m of p.modules){
    steps.set(m.id+'.solo',{policy:m.solo,parents:(m.needs??[]).map(id=>id+'.join'),assets:[m.id]});
    steps.set(m.id+'.join',{policy:m.join,parents:[m.id+'.solo'],assets:[m.id]});
  }
  steps.set('final',{policy:p.final,parents:p.modules.map(m=>m.id+'.join'),assets:p.modules.map(m=>m.id)});
  const cache=new Map();
  function inspect(key){
    if(cache.has(key))return cache.get(key);
    const lock=locks[key];
    assert(lock&&valid(lock.run),'尚未验收 '+key);
    const now=evaluate(lock.run,key);
    assert.equal(now.stamp,lock.stamp,'版本或证据变动 '+key);
    cache.set(key,now);return now;
  }
  function inputs(key,html){
    const step=steps.get(key);assert(step,'未知阶段 '+key);
    const parents=step.parents.map(k=>inspect(k).stamp);
    const source=read(html);
    if(key.endsWith('.join')){
      const solo=locks[step.parents[0]].run;
      assert(digest(source)!==json(f('runs',solo,'meta.json')).input.html,'回装必须验证独立预览以外的实际集成页');
    }
    const assets=step.assets.map(id=>{
      const prompt=read(f(id,'PROMPT.md')),code=read(f(id,'source.js'));
      assert(filled(prompt)&&filled(code),'任务书未完成或源文件为空 '+id);
      assert(source.includes(code),'页面没有原样内嵌已登记模块 '+id);
      return [id,digest(prompt),digest(code)];
    });
    return {key,plan:state.plan,parents,assets,html:digest(source)};
  }
  function evaluate(run,key){
    assert(valid(run),'非法批次名');
    const dir=f('runs',run),meta=json(path.join(dir,'meta.json'));
    assert.equal(meta.key,key);
    const current=inputs(key,meta.file);
    assert.deepEqual(current,meta.input,'采集后输入已变动，请重新采集 '+key);
    const copy=path.join(dir,'snapshot.html');
    assert.equal(digest(read(copy)),current.html,'快照已变动');
    for(const [id,brief,code] of current.assets){
      const base=path.join(dir,id+'-source');
      assert.equal(digest(read(path.join(base,'PROMPT.md'))),brief,'任务书快照异常');
      assert.equal(digest(read(path.join(base,'source.js'))),code,'实现快照异常');
    }
    const summary=check(copy,dir,steps.get(key).policy);
    assert(summary.ok,summary.blocks.join(' / '));
    assert.equal(digest(read(path.join(dir,'images','manifest.json'))),meta.images,'截图批次不符');
    if(meta.scene)assert.equal(digest(read(path.join(dir,'audit','audit.json'))),meta.scene,'检查批次不符');
    return {stamp:digest(JSON.stringify([run,meta,summary.digest])),warnings:summary.warnings};
  }
  if(op==='status'||op==='verify'){
    const status=[];
    for(const [key,step] of steps){
      try{for(const k of step.parents)inspect(k);const r=inspect(key);status.push({key,run:locks[key].run,ok:true,warnings:r.warnings})}
      catch(e){status.push({key,ok:false,reason:e.message})}
    }
    const done=status.every(s=>s.ok);
    if(!done&&op==='verify')process.exitCode=2;
    return {done,next:status.find(s=>!s.ok)?.key,status};
  }
  if(op==='capture'){
    const [key,run,html,plan]=args;
    assert(valid(run)&&html&&plan,'capture ROOT ID.solo|ID.join|final RUN HTML SHOTS.json');
    const file=path.resolve(html),input=inputs(key,file),policy=steps.get(key).policy;
    const idsInPlan=json(plan).map(x=>x.id);
    assert(policy.views.every(v=>idsInPlan.includes(v)),'计划缺少指定机位');
    const dir=f('runs',run),copy=path.join(dir,'snapshot.html');
    fs.mkdirSync(dir);fs.copyFileSync(file,copy,fs.constants.COPYFILE_EXCL);
    assert.equal(digest(read(copy)),input.html,'采集期间输入变化');
    for(const [id] of input.assets){
      fs.mkdirSync(path.join(dir,id+'-source'));
      for(const name of ['PROMPT.md','source.js'])fs.copyFileSync(f(id,name),path.join(dir,id+'-source',name));
    }
    const exec=(script,extra)=>spawnSync(process.execPath,[path.join(__dirname,script),'--html',copy,...extra],{stdio:'inherit'}).status;
    const images=path.join(dir,'images');
    const shot=exec('review.cjs',['--out',images,'--plan',plan]);
    let scene=null,code=0;
    if(!policy.skip){
      const target=path.join(dir,'audit'),rules=path.join(dir,'rules.json');
      save(rules,policy.rules||{});
      code=exec('scene-inspector.cjs',['--out',target,'--config',rules,...(!policy.rules?.motion?['--freeze']:[])]);
      if(fs.existsSync(path.join(target,'audit.json')))scene=digest(read(path.join(target,'audit.json')));
    }
    assert(shot===0&&[0,2,3].includes(code),'采集运行失败，保留本轮日志与现场');
    audit(images,true);
    save(path.join(dir,'decision.json'),{goal:policy.goal,observation:'',preserve:'',limits:'',result:'unseen'});
    save(path.join(dir,'meta.json'),{key,file,input,images:digest(read(path.join(images,'manifest.json'))),scene});
    if(code)process.exitCode=2;
    return {dir,sceneExit:code,next:'实际看图，填写 images/art.json 和 decision.json。失败则修复后换批次'};
  }
  assert(op==='accept'&&valid(args[0]),'accept ROOT RUN');
  const run=args[0],{key}=json(f('runs',run,'meta.json'));
  const result=evaluate(run,key);
  const tmp=f('.state-'+randomUUID());
  assert.equal(read(stateFile),before,'工作流有新状态，请重新读取');
  locks[key]={run,stamp:result.stamp};
  save(tmp,state);fs.renameSync(tmp,stateFile);
  return {accepted:key,run,warnings:result.warnings};
}
module.exports={main,validate};
if(require.main===module){
  try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
  catch(e){console.error(e.message);process.exitCode=1}
}

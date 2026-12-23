// Port of visual-regression.template.ts and bot-playtest.template.ts (MIT, see LICENSE.upstream).
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const fs = require('node:fs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function prepare(page, spec) {
  // No instrumentation needed for an ordinary HTML capture.
  if (spec.state != null || spec.seed != null || spec.time != null) {
    await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, {timeout: 4000});
    await page.evaluate(async ({state, seed, time, steps}) => {
      const h = window.__THREE_GAME_TEST_HOOKS__;
      const call = async (key, arg) => {
        if (typeof h[key] !== 'function') throw Error('missing test hook: '+key);
        return h[key](arg);
      };
      if (h.setPausedForScreenshot) await h.setPausedForScreenshot(false);
      if (seed != null) await call('seed', seed);
      if (state != null && (await call('setState',state))?.state !== state)
        throw Error('state not acknowledged: '+state);
      if (!steps?.length) await call('setPausedForScreenshot',true);
      if (time != null && (await call('seek',time))?.time !== time)
        throw Error('time not acknowledged: '+time);
      await h.hideDebugUi?.(true);
    }, spec);
  }
  await sleep(spec.waitMs ?? 350);
  await settle(page);
}

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
}

async function play(page, steps, log) {
  const sample = () => page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__ ?? null);
  log.push({step:0, diagnostics:await sample()});
  for (const [i, step] of steps.entries()) {
    const ms = step.ms ?? 100;
    if (step.keys) {
      try {
        for (const key of step.keys) await page.keyboard.down(key);
        await sleep(ms);
      } finally {
        for (const key of [...step.keys].reverse()) await page.keyboard.up(key);
      }
    } else if (step.click) await page.mouse.click(...step.click);
    else if (step.tap) await page.touchscreen.tap(...step.tap);
    else if (step.drag) {
      const [a,b,c,d] = step.drag;
      await page.mouse.move(a,b);
      await page.mouse.down();
      try { await page.mouse.move(c,d,{steps:12}); } finally { await page.mouse.up(); }
    } else await sleep(ms);
    await settle(page);
    const diagnostics = await sample();
    log.push({step:i+1, diagnostics});
    if (step.expect) {
      const {field, op, value} = step.expect;
      const get = obj => field.split('.').reduce((a,k)=>a?.[k],obj);
      const current = get(diagnostics);
      const initial = get(log[0].diagnostics);
      const ok = op === 'changed' ? initial !== undefined && current !== initial :
        op === 'eq' ? current === value :
        typeof current === 'number' && typeof value === 'number' &&
          (op === 'gte' ? current >= value : current <= value);
      assert(current !== undefined && ok, 'step '+(i+1)+' failed: '+JSON.stringify(step.expect)+' actual='+JSON.stringify(current));
    }
  }
}

// Per-pixel maximum absolute channel difference, measured on CSS pixels.
function compare(candidate, baseline, out, spec) {
  const a = PNG.sync.read(candidate), b = PNG.sync.read(baseline);
  assert(a.width===b.width && a.height===b.height,'baseline size mismatch');
  const diff = new PNG({width:a.width,height:a.height});
  const tolerance = spec.tolerance ?? 20;
  let changed = 0;
  for (let i=0;i<a.data.length;i+=4) {
    let delta = 0;
    for (let k=0;k<4;k++) delta=Math.max(delta,Math.abs(a.data[i+k]-b.data[i+k]));
    const hit=delta>tolerance;
    if (hit) changed++;
    diff.data[i]=hit?255:a.data[i]>>2;
    diff.data[i+1]=hit?30:a.data[i+1]>>2;
    diff.data[i+2]=hit?120:a.data[i+2]>>2;
    diff.data[i+3]=255;
  }
  fs.writeFileSync(out,PNG.sync.write(diff));
  const ratio=changed/(a.width*a.height), limit=spec.maxDiff ?? 0.01;
  return {ratio,changed,tolerance,limit,ok:ratio<=limit};
}
module.exports={prepare,play,compare};

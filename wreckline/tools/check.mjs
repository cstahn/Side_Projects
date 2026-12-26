#!/usr/bin/env node
/* Automated play checks in the real game, driven by the bot through player inputs. No drawing, so game time runs fast.
   node tools/check.mjs [soak|score|restart|memory|modes|chaos|all] [--minutes 10] [--seed 7] [--only race] */
import { open } from './lib/page.mjs';
const A = process.argv.slice(2), what = A[0] && !A[0].startsWith('--') ? A[0] : 'all', opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, minutes = +opt('minutes', 10), seed = +opt('seed', 7);
const { p, errors, ev, close } = await open(); let fails = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const finite = `(()=>{let bad=0;for(const v of __wl.g.vehicles.list){if(![v.pos.x,v.pos.y,v.pos.z,v.vel.x,v.vel.y,v.vel.z].every(Number.isFinite))bad++;}return bad})()`;
async function drive(style, secs, sd, each) { await ev(`__wl.manual();__wl.seed(${sd});__wl.play('roam','free');__wl.bot(true,'${style}',${sd})`); let s; for (let t = 0; t < secs; t += 5) { s = await ev(`__wl.seconds(5,'none')`); if (each) await each(s, t + 5); } return s; }
const checks = {
  async soak() {
    const t0 = Date.now(); let fell = 0, nan = 0, still = 0, far = 0, lastPos = null, stuckRuns = 0, m0 = 0; const phys = [];
    const s = await drive('wrecker', minutes * 60, seed, async (q, t) => { if (t === 120) m0 = await ev('gc&&gc();__wl.perf().heapMB'); // the city streams in during the first two minutes
      if (q.pos[1] < -9 && q.pos[1] < (await ev(`__wl.g.world.groundY(${q.pos[0]},${q.pos[2]})`)) - 2) { fell++; console.log('  below the ground at', q.pos.join(', '), 'after', t, 's'); } /* a dive to the sea floor is allowed */ nan += await ev(finite); if (lastPos && Math.hypot(q.pos[0] - lastPos[0], q.pos[2] - lastPos[2]) < 3) { still++; if (still >= 2) stuckRuns++; } else still = 0; lastPos = q.pos; far += await ev(`__wl.g.vehicles.list.filter(v=>v.pos.y<-12).length`); phys.push((await ev('__wl.perf()')).physicsMs); }); phys.sort((a, b) => a - b); const mid = phys[phys.length >> 1], p90 = phys[Math.floor(phys.length * .9)];
    const m1 = await ev('gc&&gc();__wl.perf().heapMB'); console.log(`  ${minutes} min of play in ${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify(s));
    ok(nan === 0, `no broken numbers (${nan})`); ok(fell === 0, `player never fell through the world (${fell})`); ok(far <= 2, `vehicles below the world: ${far} samples`); ok(stuckRuns <= minutes * 0.3, `player stuck for 10 s or more: ${stuckRuns} times`); ok(m1 - m0 < 60, `memory after minute 2: ${m0} MB, at the end ${m1} MB`); ok(s.total > 0, `banked ${s.total} points`); ok(mid < 5, `physics step: middle ${mid} ms, 9 of 10 under ${p90} ms on this machine`);
  },
  async score() {
    // 60 s each on several seeds; the open chain is banked at the end like the modes do
    const run = async (style) => { const a = []; for (let i = 0; i < 5; i++) { await drive(style, 60, seed + i * 11); a.push(await ev(`(__wl.g.score.bank(true), __wl.g.score.total)`)); } return a.sort((x, y) => x - y); };
    const c = await run('casual'), w = await run('wrecker'); console.log('  casual ', c.join(' '), '\n  wrecker', w.join(' ')); ok(c[2] > 15000 && c[2] < 230000 /* v0.3, 20 minutes each: middle 121k for the careful and 130k for the one that rams everything; five runs alone wander between 94k and 218k */, `casual driver, middle of 5 runs: ${c[2]}`); ok(w[2] > 15000 && w[2] < 230000, `aggressive driver, middle of 5 runs: ${w[2]}`); ok(Math.max(...c, ...w) < 400000 /* the line for three stars after the two minutes of a Rush */, 'no lucky minute brings three stars by itself (400k)');
    const q = await ev(`(()=>{__wl.play('roam','rush');__wl.bot(true,'casual',3);let t=0;while(t<600&&!(__wl.g.score.chain.pot>0||__wl.g.score.total>0)){__wl.step(6,'none');t+=6}return t/60})()`); ok(q <= 6, `first points after ${q} s`);
  },
  async restart() { const t = await ev(`(()=>{const a=[];for(let i=0;i<20;i++){const t0=performance.now();__wl.play('roam','rush');a.push(performance.now()-t0);__wl.seconds(2,'none')}return a})()`); const worst = Math.max(...t.slice(1)); ok(worst < 120, `restart takes ${worst.toFixed(0)} ms at worst`); },
  async memory() { await drive('wrecker', 60, 3); const a = await ev('gc&&gc();__wl.perf()'); for (let i = 0; i < 5; i++) await drive('wrecker', 60, 10 + i); const b = await ev('gc&&gc();__wl.perf()'); console.log('  before', JSON.stringify(a), '\n  after ', JSON.stringify(b)); ok(b.heapMB - a.heapMB < 20, 'heap is flat over 5 runs'); ok(b.geometries - a.geometries < 60, 'geometries are pooled'); ok(b.colliders - a.colliders < 200, 'colliders are cleaned up'); },
  async modes() {
    const list = await ev(`import('/src/modes/events.ts').then((m) => m.allEvents ? m.allEvents(__wl.g) : m.EVENTS).then((l) => l.map((e) => [e.mode, e.id, e.name]))`); const only = opt('only', '');
    for (const [mode, id, name] of list) {
      if (only && !(mode + ' ' + id).includes(only)) continue; if (id === 'roam' || mode === 'pileup') continue;
      const r = await ev(`(()=>{__wl.manual();__wl.seed(${seed});__wl.play('${mode}','${id}');__wl.bot(true,'${mode === 'race' ? 'racer' : 'wrecker'}',${seed});const g=__wl.g;let t=0;while(t<600&&g.playing){__wl.seconds(2,'none');t+=2}const x=g.modes.result;return {t,over:!g.playing,screen:g.ui.screen,place:x&&x.place,score:x&&x.score,stars:x&&x.stars,wrecks:x&&x.wrecks,scrap:x&&x.scrap}})()`);
      ok(r.over && r.score !== null, `${mode.padEnd(7)} ${name.padEnd(24)} ${r.over ? 'finished' : 'NOT FINISHED'} after ${r.t} s, place ${r.place}, score ${r.score}, stars ${r.stars}, wrecks ${r.wrecks}, scrap ${r.scrap}`);
    }
    if (!only || only.includes('crash') || only.includes('pileup')) { // Crash Mode is open-ended: a run ends with the bill
      const sites = await ev(`(async()=>{const b=await import('/src/modes/crash/bot.ts'),l=await import('/src/modes/crash/list.ts');const g=__wl.g,m=()=>g.modes.rules.pileup,bot=(window.__cb=new b.CrashBot(g,m));g.systems.splice(1,0,{id:'crash-bot',fixedUpdate:(d)=>bot.fixedUpdate(d)});__wl.bot(false);return l.allSites().map(x=>[x.id,x.name])})()`);
      ok(sites.length === 14, `${sites.length} of 14 crash sites are in the city`);
      for (const [id, name] of sites) { const r = await ev(`(()=>{const g=__wl.g;__wl.seed(${seed});__wl.play('pileup','crash-${id}');__cb.start('decent',${seed});let t=0;while(t<150&&!['bill','done'].includes(g.modes.view.crash?.phase)){__wl.seconds(1,'none');t++}const c=g.modes.view.crash;__wl.seconds(6,'none');const bill=c.bill;g.input.press('back');return {t,phase:c.phase,bill,medal:c.medal,blasts:c.detonator.blasts,steps:c.plan.filter(p=>p.done).length}})()`); ok(r.t < 150 && r.bill > 0, `crash   ${name.padEnd(24)} bill $${r.bill.toLocaleString('en')}, medal ${['none', 'bronze', 'silver', 'gold'][r.medal]}, ${r.blasts} blasts, ${r.steps} plan steps, ${r.t} s`); }
    }
  },
  async chaos() { let nan = 0; await drive('chaos', 180, seed, async () => { nan += await ev(finite); }); ok(nan === 0, 'three minutes of random buttons, no broken numbers'); },
};
try { for (const k of what === 'all' ? Object.keys(checks) : [what]) { console.log('== ' + k); await checks[k](); } } catch (e) { fails++; console.log('CRASH', e.message.slice(0, 800)); }
const uniq = [...new Set(errors)]; ok(uniq.length === 0, `page errors: ${uniq.length}`); uniq.slice(0, 8).forEach((e) => console.log('   ', e)); await close(); process.exit(fails ? 1 : 0);

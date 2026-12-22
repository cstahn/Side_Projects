#!/usr/bin/env node
/* Automated play checks in the real game, driven by the bot through player inputs. No drawing, so game time runs fast.
   node tools/check.mjs [soak|score|restart|memory|chaos|all] [--minutes 10] [--seed 7] */
import { open } from './lib/page.mjs';
const A = process.argv.slice(2), what = A[0] && !A[0].startsWith('--') ? A[0] : 'all', opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, minutes = +opt('minutes', 10), seed = +opt('seed', 7);
const { p, errors, ev, close } = await open(); let fails = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const finite = `(()=>{let bad=0;for(const v of __wl.g.vehicles.list){if(![v.pos.x,v.pos.y,v.pos.z,v.vel.x,v.vel.y,v.vel.z].every(Number.isFinite))bad++;}return bad})()`;
async function drive(style, secs, sd, each) { await ev(`__wl.manual();__wl.seed(${sd});__wl.play('roam','free');__wl.bot(true,'${style}',${sd})`); let s; for (let t = 0; t < secs; t += 5) { s = await ev(`__wl.seconds(5,'none')`); if (each) await each(s, t + 5); } return s; }
const checks = {
  async soak() {
    const t0 = Date.now(); let fell = 0, nan = 0, still = 0, far = 0, lastPos = null, stuckRuns = 0, maxPhys = 0; const m0 = await ev('gc&&gc();__wl.perf().heapMB');
    const s = await drive('wrecker', minutes * 60, seed, async (q) => { if (q.pos[1] < -8) fell++; nan += await ev(finite); if (lastPos && Math.hypot(q.pos[0] - lastPos[0], q.pos[2] - lastPos[2]) < 3) { still++; if (still >= 2) stuckRuns++; } else still = 0; lastPos = q.pos; far += await ev(`__wl.g.vehicles.list.filter(v=>v.pos.y<-12).length`); maxPhys = Math.max(maxPhys, (await ev('__wl.perf()')).physicsMs); });
    const m1 = await ev('gc&&gc();__wl.perf().heapMB'); console.log(`  ${minutes} min of play in ${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify(s));
    ok(nan === 0, `no broken numbers (${nan})`); ok(fell === 0, `player never fell through the world (${fell})`); ok(far <= 2, `vehicles below the world: ${far} samples`); ok(stuckRuns <= minutes * 0.3, `player stuck for 10 s or more: ${stuckRuns} times`); ok(m1 - m0 < 40, `memory grew ${m1 - m0} MB (${m0} to ${m1})`); ok(s.total > 0, `banked ${s.total} points`); ok(maxPhys < 5, `worst sampled physics step ${maxPhys} ms on this machine`);
  },
  async score() {
    // 60 s each on several seeds; the open chain is banked at the end like the modes do
    const run = async (style) => { const a = []; for (let i = 0; i < 5; i++) { await drive(style, 60, seed + i * 11); a.push(await ev(`(__wl.g.score.bank(true), __wl.g.score.total)`)); } return a.sort((x, y) => x - y); };
    const c = await run('casual'), w = await run('wrecker'); console.log('  casual ', c.join(' '), '\n  wrecker', w.join(' ')); ok(c[2] > 3000 && c[2] < 120000, `casual driver, middle of 5 runs: ${c[2]}`); ok(w[2] > 8000, `aggressive driver, middle of 5 runs: ${w[2]}`); ok(Math.max(...c, ...w) < 900000, 'no run explodes the scale');
    const q = await ev(`(()=>{__wl.play('roam','rush');__wl.bot(true,'casual',3);let t=0;while(t<600&&!(__wl.g.score.chain.pot>0||__wl.g.score.total>0)){__wl.step(6,'none');t+=6}return t/60})()`); ok(q <= 6, `first points after ${q} s`);
  },
  async restart() { const t = await ev(`(()=>{const a=[];for(let i=0;i<20;i++){const t0=performance.now();__wl.play('roam','rush');a.push(performance.now()-t0);__wl.seconds(2,'none')}return a})()`); const worst = Math.max(...t.slice(1)); ok(worst < 120, `restart takes ${worst.toFixed(0)} ms at worst`); },
  async memory() { await drive('wrecker', 60, 3); const a = await ev('gc&&gc();__wl.perf()'); for (let i = 0; i < 5; i++) await drive('wrecker', 60, 10 + i); const b = await ev('gc&&gc();__wl.perf()'); console.log('  before', JSON.stringify(a), '\n  after ', JSON.stringify(b)); ok(b.heapMB - a.heapMB < 20, 'heap is flat over 5 runs'); ok(b.geometries - a.geometries < 60, 'geometries are pooled'); ok(b.colliders - a.colliders < 200, 'colliders are cleaned up'); },
  async chaos() { let nan = 0; await drive('chaos', 180, seed, async () => { nan += await ev(finite); }); ok(nan === 0, 'three minutes of random buttons, no broken numbers'); },
};
try { for (const k of what === 'all' ? Object.keys(checks) : [what]) { console.log('== ' + k); await checks[k](); } } catch (e) { fails++; console.log('CRASH', e.message.slice(0, 800)); }
const uniq = [...new Set(errors)]; ok(uniq.length === 0, `page errors: ${uniq.length}`); uniq.slice(0, 8).forEach((e) => console.log('   ', e)); await close(); process.exit(fails ? 1 : 0);

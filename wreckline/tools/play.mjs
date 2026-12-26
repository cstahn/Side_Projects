#!/usr/bin/env node
/* Play the game by hand from the command line (for playtesters who only see the screen).
   Game time only moves while you act, so a slow machine does not hurt you.

   node tools/play.mjs start  NAME [--touch] [--upright] [--size 844x390] [--page index.html]     opens a private game, prints the first picture path
                                                                                      --upright = a phone in the Claude app: the page (390x700) stays upright, the game lies across on it. You see, tap and steer as if you held the phone sideways
   node tools/play.mjs do     NAME "ACTIONS" [--shots 4] [--cols 2]                   acts, then saves a contact sheet of what you saw
   node tools/play.mjs look   NAME                                                     one picture of right now
   node tools/play.mjs stop   NAME

   ACTIONS, separated by ;
     W+SHIFT 1.5        hold keys for 1.5 s of game time (W A S D arrows SPACE=drift SHIFT=turbo)
     E 0.1              press a key briefly (Q bank, E set piece, F power-up, H lights/horn, R reset, X detonate, ESC pause, TAB the whole course for 4 s in a race, M full map, ENTER)
     wait 2             do nothing for 2 s
     click PLAY         click or tap the button with this text (menus)
     clickat 420 300    click or tap a point
     thumb -0.6+GAS 1.2 (touch) hold the left thumb at -1..1 and buttons for 1.2 s. Nothing gives gas by itself: without GAS the car rolls out.
                        Buttons: GAS, TURBO (taps GAS twice and holds it), DRIFT, BRAKE, FIRE:  thumb 0+TURBO 2   thumb 0.8+GAS+DRIFT 0.6   thumb 0+BRAKE 0.8   thumb 0+GAS+FIRE 0.2
                        Two thumb actions in a row are two touches: the gas drops for a moment in between, as when a thumb is lifted
     turn               (--upright) the page turns after all, or back: what a phone without rotation lock does
     bot wrecker 10     let the built-in driver play 10 s while you watch (racer, wrecker, casual)
   Pictures are taken evenly over the whole action list. Reaction time: act in slices of 0.3 to 1.5 s, like a person. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const A = process.argv.slice(2), [cmd, name] = A, D = process.env.WL_PLAY ?? '/tmp/wl-play' /* where pictures go */; fs.mkdirSync(D, { recursive: true }); const opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] ?? true); }, info = path.join(D, name + '.json');
if (!cmd || !name || cmd === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
const call = (body) => new Promise((ok, no) => { const { port } = JSON.parse(fs.readFileSync(info)); const r = http.request({ port, method: 'POST', timeout: 600000 }, (s) => { let t = ''; s.on('data', (d) => (t += d)); s.on('end', () => ok(t)); }); r.on('error', no); r.end(JSON.stringify(body)); });
if (cmd === 'start') {
  const log = fs.openSync(path.join(D, name + '.log'), 'w'); try { fs.unlinkSync(info); } catch {} spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve', name, ...A.slice(2)], { detached: true, stdio: ['ignore', log, log] }).unref();
  for (let i = 0; i < 400 && !fs.existsSync(info); i++) await new Promise((r) => setTimeout(r, 500)); if (!fs.existsSync(info)) { console.log('did not start:', fs.readFileSync(path.join(D, name + '.log'), 'utf8').slice(-800)); process.exit(1); } console.log(await call({ look: 1 }));
} else if (cmd === 'do') console.log(await call({ actions: A[2], shots: +opt('shots', 4), cols: +opt('cols', 2) }));
else if (cmd === 'look') console.log(await call({ look: 1 }));
else if (cmd === 'stop') { try { console.log(await call({ stop: 1 })); } catch { console.log('already gone'); } }
else if (cmd === 'serve') {
  const { open } = await import('./lib/page.mjs'), upright = A.includes('--upright'), touch = upright || A.includes('--touch'), G = await open(opt('page', upright ? 'index.html?full&phone' : 'index.html?full'), { size: opt('size', upright ? '390x700' : '844x390'), scale: +opt('scale', 1.5), touch, upright, timeout: 300 }), p = G.p; let n = 0; await G.ev('__wl.manual()'); const idle = () => { clearTimeout(idle.t); idle.t = setTimeout(async () => { await G.close(); process.exit(0); }, 25 * 60e3); }; idle();
  const K = { W: 'w', A: 'a', S: 's', D: 'd', SPACE: ' ', SHIFT: 'Shift', ESC: 'Escape', TAB: 'Tab', ENTER: 'Enter', UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight' }; const key = (k) => K[k.toUpperCase()] ?? (k.length === 1 ? k.toLowerCase() : k);
  const snap = async (f) => { await G.ev(`__wl.step(1,'last')`); return G.shot(f); }; const cdp = touch ? await p.context().newCDPSession(p) : null;
  const parse = (s) => String(s).split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [a, ...r] = x.split(/\s+/); if (a === 'wait') return { t: +r[0] }; if (a === 'click') return { click: r.join(' '), t: .1 }; if (a === 'clickat') return { at: [+r[0], +r[1]], t: .1 }; if (a === 'turn') return { turn: 1, t: .3 }; if (a === 'bot') return { bot: r[0], t: +r[1] }; if (a === 'thumb') { const [v, ...b] = r[0].split('+'); return { thumb: +v, btn: b, t: +r[1] }; } return { keys: a.split('+').map(key), t: +(r[0] ?? .1) }; });
  const btnAt = async (t) => p.evaluate((t) => { // the round touch buttons by their name, everything else by what it says
    const pad = { GAS: 'gas', TURBO: 'gas', RESET: 'gas', BOOM: 'gas', DETONATE: 'gas', DRIFT: 'drift', SLOW: 'drift', BRAKE: 'brake', FIRE: 'fire' }[t.toUpperCase()], q = pad && document.querySelector('.touch.on .p-' + pad); if (q) { const r = q.getBoundingClientRect(); if (r.width > 8 && getComputedStyle(q).visibility !== 'hidden') return [r.x + r.width / 2, r.y + r.height / 2]; }
    const all = [...document.querySelectorAll('button,[role=button],[data-hold],[data-act],.pad,.nav')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).visibility !== 'hidden'; }), T = t.toUpperCase(), says = (e) => [e.getAttribute('aria-label'), e.textContent, e.dataset.hold, e.dataset.act].join(' ').toUpperCase();
    const L = all.filter((e) => says(e).includes(T)), e = L[0] ?? all.find((e) => String(e.className).toUpperCase().includes('P-' + T)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, t);
  let clock = Date.now() / 1000; /* fingers live in game time: a press of 0.3 s is one for the pedals too, however long this machine needs for it (core/pedals.ts) */ const touchAt = (type, L) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: clock, touchPoints: L.map(({ x, y, id }) => ({ x, y, id })) });
  async function act(body) {
    const list = parse(body.actions), total = list.reduce((s, a) => s + (a.t || 0), 0), want = Math.max(1, body.shots), every = total / want, files = []; let t = 0, next = every, note = [];
    for (const a of list) {
      let pts = null; if (a.keys) for (const k of a.keys) await p.keyboard.down(k); if (a.bot) await G.ev(`__wl.bot(true,'${a.bot}',${100 + n})`);
      if (a.turn) { const v = p.viewportSize(); await p.setViewportSize({ width: v.height, height: v.width }); await p.waitForTimeout(400); }
      if (a.click) { const at = await btnAt(a.click); if (!at) note.push(`no button "${a.click}" on screen`); else touch ? await p.touchscreen.tap(...at) : await p.mouse.click(...at); await p.waitForTimeout(250); } if (a.at) { const q = await G.to(...a.at); touch ? await p.touchscreen.tap(...q) : await p.mouse.click(...q); await p.waitForTimeout(250); }
      if (a.thumb !== undefined && cdp) { const { w: W, h: H } = await G.stage(), x0 = W * .16, y0 = H * .68, on = async (x) => { const q = await G.to(x, y0); return { x: q[0], y: q[1], id: 1 }; }; pts = [await on(x0)]; for (const [i, b] of (a.btn ?? []).entries()) { const at = await btnAt(b); if (at) pts.push({ x: at[0], y: at[1], id: 2 + i, twice: b.toUpperCase() === 'TURBO' }); else note.push(`no button ${b}`); } clock += 0.3; /* never half of a double tap by accident */ const once = pts.filter((q) => !q.twice); if (once.length < pts.length) { await touchAt('touchStart', pts); clock += 0.1; await touchAt('touchEnd', []); clock += 0.1; } await touchAt('touchStart', pts); pts[0] = await on(x0 + a.thumb * W * .085); await touchAt('touchMove', pts); }
      let left = a.t || 0; while (left > 1e-3) { const d = Math.min(left, Math.max(1 / 60, next - t)); await G.ev(`__wl.seconds(${d},'none')`); left -= d; t += d; clock += d; if (t >= next - 1e-3 && files.length < want) { files.push(await snap(path.join(D, `${name}_${n}_${files.length}.png`))); next += every; } }
      if (a.keys) for (const k of [...a.keys].reverse()) await p.keyboard.up(k); if (a.bot) await G.ev('__wl.bot(false)'); if (pts) await touchAt('touchEnd', []);
    }
    const out = path.join(D, `${name}_${n++}.png`); if (!files.length) await snap(out); else { execFileSync('/opt/bvenv/bin/python', ['-c', `import sys;from PIL import Image;c=int(sys.argv[2]);I=[Image.open(f).convert('RGB') for f in sys.argv[3:]];w,h=I[0].size;c=min(c,len(I));r=-(-len(I)//c);S=Image.new('RGB',(w*c,h*r));[S.paste(im,((i%c)*w,(i//c)*h)) for i,im in enumerate(I)];S.save(sys.argv[1])`, out, String(body.cols), ...files]); files.forEach((f) => fs.unlinkSync(f)); }
    return `${out}${note.length ? '\nnote: ' + note.join('; ') : ''}${G.errors.length ? '\nTHE GAME REPORTED AN ERROR: ' + [...new Set(G.errors)].slice(-3).join(' | ') : ''}`;
  }
  let busy = Promise.resolve(); const s = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { idle(); busy = busy.then(async () => { const o = JSON.parse(b); try { if (o.stop) { r.end('stopped'); await G.close(); process.exit(0); } r.end(o.look ? await snap(path.join(D, `${name}_look${n++}.png`)) : await act(o)); } catch (e) { r.end('ERROR ' + e.message); } }); }); }).listen(0, '127.0.0.1', () => fs.writeFileSync(info, JSON.stringify({ port: s.address().port, pid: process.pid })));
}

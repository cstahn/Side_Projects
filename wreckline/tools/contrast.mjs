#!/usr/bin/env node
/* Can the numbers be read? Drives to six bright places, takes the picture with the words and one where only the letters are see-through (their shade stays), and gives for every text the contrast
   (WCAG) of its colour against the ground right behind it: the brightest tenth of the box, not the average.
   node tools/contrast.mjs <outdir> [--old]     --old: with the shade of before v0.3's repair round, for comparison */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { open } from './lib/page.mjs';
const out = path.resolve(process.argv[2]), old = process.argv.includes('--old'); fs.mkdirSync(out, { recursive: true }); const G = await open('index.html?full', { size: '844x390', scale: 1.3, touch: true, timeout: 400 }), p = G.p;
const OLD = `#ui .hud { --ink-shade: 0 0 .12rem rgba(0,0,0,.75), 0 .1rem .25rem rgba(0,0,0,.6), 0 0 .8rem rgba(0,0,0,.5) !important; } #ui .hud::before { background: linear-gradient(180deg, rgba(8,9,12,.34), rgba(8,9,12,0) 9rem) !important; } #ui .touch.calm-l .stick, #ui .touch.calm-r .pad, #ui .hud.calm .flashbtn { opacity: .35 !important; } #ui .touch .st-l { background: rgba(12,14,18,.36) !important; } #ui .touch .pad::before, #ui .flashbtn::before { background: rgba(12,14,18,.48) !important; }`;
const at = (x, z, h, hour, w = 'clear') => `S('roam','roam',${hour},'${w}'); { const g=__wl.g,y=g.world.groundY(${x},${z}); g.vehicles.place(g.vehicles.player,{x:${x},y:y+.3,z:${z}},${h},12,true); } T(50);`;
const SC = {
  sand: at(-300, 850, -1.57, 14.5), sunset: at(300, 852, 1.57, 18.2), spray: at(210, 860, 3.14, 14.5) + ` __wl.input({throttle:1}); for(let i=0;i<240&&__wl.g.vehicles.player.pos.y>-1.2;i++) __wl.step(1,'none'); T(8);`,
  neon: `S('roam','roam',23.5,'clear'); { const g=__wl.g,s=g.world.resetPoint({x:-290,y:0,z:31},-1.57); g.vehicles.place(g.vehicles.player,s.pos,s.heading,20,true); } T(40);`,
  arena: `S('arena','arena-bowl',null,null); for(let i=0;i<1200&&__wl.g.modes.view.phase!=='play';i++) __wl.step(1,'none'); T(60);`,
  wall: `S('race','race-candy',11,'clear'); for(let i=0;i<1200&&__wl.g.modes.view.phase!=='play';i++) __wl.step(1,'none'); __wl.input({throttle:1}); T(60);`,
};
await G.ev(`window.S=(m,e,h,w)=>{ __wl.manual(true); __wl.seed(11); const d=__wl.g.save.d; d.tutorial=-1; d.stats.runs=9; d.found=['x']; d.level=12; __wl.play(m,e); if(h!==null) __wl.hour(h); if(w) __wl.weather(w); }; window.T=(n)=>{ __wl.g.input.device='touch'; const c=__wl.g.score; if(__wl.g.modes.view.mode==='roam') c.action('task','X',1234,{mult:4}); __wl.step(n,'none'); if(__wl.g.modes.view.mode==='roam') c.action('drift','DRIFT',812); __wl.step(4); document.querySelectorAll('#ui .touch').forEach(t=>t.classList.add('calm-l','calm-r')); document.querySelector('#ui .hud').classList.add('calm'); }`);
if (old) await p.addStyleTag({ content: OLD }); await p.addStyleTag({ content: '#ui *{transition:none!important}' }); const rows = [];
for (const [n, js] of Object.entries(SC)) {
  await G.ev(`(async()=>{${js}})()`); const boxes = await p.evaluate(() => { const R = []; for (const [k, s] of [['score', '.score-num'], ['multiplier', '.potwrap.on .pot-x'], ['pot', '.potwrap.on .pot-num'], ['table', '.st.on span'], ['find', '.findl.on b'], ['sign', '.way.on .way-t'], ['time', '.race.on .race-big'], ['lights', '.flashbtn .sys-w'], ['brake', '.p-brake span'], ['drift', '.p-drift span'], ['boost', '.p-boost > span']]) { const e = document.querySelector('#ui ' + s), r = e?.getBoundingClientRect(), c = e && getComputedStyle(e); if (!r || r.width < 4 || c.visibility === 'hidden') continue; let o = 1; for (let q = e; q && q.id !== 'ui'; q = q.parentElement) o *= +getComputedStyle(q).opacity; if (o < 0.05) continue; R.push({ k, x: r.x, y: r.y, w: r.width, h: r.height, c: c.color, o }); } return R; });
  const a = path.join(out, n + '.png'), b = path.join(out, n + '-bare.png'); await p.screenshot({ path: a }); const tag = await p.addStyleTag({ content: '#ui .hud *, #ui .touch * { color: transparent !important; } #ui .touch svg, #ui .hud svg { visibility: hidden !important; }' }); await p.screenshot({ path: b }); await tag.evaluate((e) => e.remove()); rows.push({ n, b, boxes });
}
await G.close(); fs.writeFileSync(path.join(out, 'boxes.json'), JSON.stringify(rows));
console.log(execFileSync('python3', ['-c', `
import json,sys,re
from PIL import Image
L=lambda c:sum(k*((v/12.92) if v<=.04045 else ((v+.055)/1.055)**2.4) for k,v in zip((.2126,.7152,.0722),[x/255 for x in c]))
for r in json.load(open(sys.argv[1])):
    im=Image.open(r['b']).convert('RGB'); o=[]
    for b in r['boxes']:
        s=1.3; px=list(im.crop((int(b['x']*s),int(b['y']*s),int((b['x']+b['w'])*s)+1,int((b['y']+b['h'])*s)+1)).getdata()); px.sort(key=L); bg=px[int(len(px)*.9)]; c=[float(v) for v in re.findall(r'[\\d.]+',b['c'])][:3]; f=[c[i]*b['o']+bg[i]*(1-b['o']) for i in range(3)]; x,y=sorted((L(f),L(bg))); o.append('%s %.1f'%(b['k'],(y+.05)/(x+.05)))
    print(r['n'].ljust(7),'  '.join(o))
`, path.join(out, 'boxes.json')]).toString()); console.log(G.errors.join('\n').slice(0, 800));

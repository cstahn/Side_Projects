/** The sound desk: audio-dev.html. Plays everything without the game. window.__audio is there for tests. */
import { loadFonts } from '../ui/fonts';
import type { EngineState, Game } from '../core/contracts';
import { Events } from '../core/events';
import { DEFS } from '../vehicle/defs';
import { createAudio } from './audio';
import { CAR_VOICE, Gearbox } from './gearbox';
import type { OtherCar } from './engine';
import { SOUNDS } from './sounds';

void loadFonts();
const $ = (id: string) => document.getElementById(id)!, events = new Events(), settings = { v: { music: 0.7, sfx: 0.9, quality: 'high' } };
const g = { events, settings, time: { now: 0, real: 0, scale: 1, frame: 0 }, playing: true, paused: false } as unknown as Game;
const a = createAudio(g, { auto: false });
const btn = (to: HTMLElement, text: string, f: (b: HTMLButtonElement) => void) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => { a.unlock(); f(b); }; to.append(b); return b; };
const val: Record<string, number> = {};
const slide = (to: HTMLElement, id: string, text: string, min: number, max: number, v: number) => {
  const l = document.createElement('label'), r = document.createElement('input'), o = document.createElement('i'); l.append(text, r, o); r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String((max - min) / 200); r.value = String(v); val[id] = v;
  const show = () => { val[id] = +r.value; o.textContent = (+r.value).toFixed(max > 20 ? 0 : 2); }; r.oninput = show; show(); to.append(l); return (x: number) => { r.value = String(x); show(); };
};
const one = (box: HTMLElement, b: HTMLElement) => { box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); };

// ---------------------------------------------------------------- engine
let voice = 'muscle', running = false, dt = 1 / 60; const VB = $('voices');
for (const [car, v] of Object.entries(CAR_VOICE)) btn(VB, `${DEFS[car]?.name ?? car}: ${v.split('@')[0]}`, (b) => { voice = v; carId = car; running = true; one(VB, b); }); btn(VB, 'Traffic pod (electric)', (b) => { voice = 'electric'; running = true; one(VB, b); }); btn(VB, 'Engine off', (b) => { running = false; one(VB, b); });
let carId = 'rivet'; const held = { gas: false, brake: false, boost: false, drift: false }, DR = $('drive'); let auto = false;
for (const [k, t] of [['gas', 'Gas'], ['brake', 'Brake'], ['boost', 'Boost'], ['drift', 'Drift']] as const) { const b = btn(DR, t, () => {}); const on = (x: boolean) => (e: Event) => { e.preventDefault(); a.unlock(); held[k] = x; if (x) { auto = true; running = true; } b.classList.toggle('on', x); }; b.onpointerdown = on(true); b.onpointerup = b.onpointerleave = b.onpointercancel = on(false); }
btn(DR, 'Back to sliders', () => { auto = false; });
const E = $('eng'), up: Record<string, (x: number) => void> = {};
for (const [id, t, m, v] of [['rpm', 'Revs', 1, 0.25], ['load', 'Throttle', 1, 0.5], ['gear', 'Gear', 6, 2], ['speed', 'Speed m/s', 85, 20], ['boost', 'Boost', 1, 0], ['skid', 'Tyre slide', 1, 0], ['scrape', 'Scraping', 1, 0], ['wet', 'Wet road', 1, 0]] as const) up[id] = slide(E, id, t, 0, m, v);
const box = new Gearbox(), state: EngineState = { rpm: 0, load: 0, gear: 1, speed: 0, boost: 0, skid: 0, scrape: 0, air: false, wet: 0 };
const car = { def: DEFS.rivet, input: { throttle: 0, brake: 0, steer: 0, drift: false, boost: false, pitch: 0 }, fwdSpeed: 0, latSpeed: 0, speed: 0, grounded: 4, airTime: 0, drifting: false, boosting: false, wrecked: false };
function drive(): EngineState {
  car.def = DEFS[carId] ?? DEFS.rivet; const h = car.def.handling, i = car.input; i.throttle = held.gas || held.boost ? 1 : 0; i.brake = held.brake ? 1 : 0; car.boosting = held.boost; car.drifting = held.drift && car.speed > 8;
  const top = held.boost ? h.boostSpeed : h.topSpeed, acc = i.throttle * (held.boost ? h.boostAccel : h.accel) * Math.max(0, 1 - car.fwdSpeed / top) * 1.6 - (held.brake ? h.brake : 0) - 1.2; car.fwdSpeed = Math.max(0, car.fwdSpeed + acc * dt); car.speed = car.fwdSpeed; car.latSpeed += ((car.drifting ? 8 : 0) - car.latSpeed) * Math.min(1, dt * 6);
  const s = box.update(car as never, voice, dt, val.wet, val.scrape); for (const k of ['rpm', 'load', 'gear', 'speed', 'boost', 'skid'] as const) up[k](s[k] as number); return s;
}
// ---------------------------------------------------------------- music
const TB = $('tracks'), M = $('mus'); for (const t of ['menu', 'roam', 'race', 'arena', 'none'] as const) btn(TB, t === 'none' ? 'Stop' : { menu: 'Menu: Wet Concrete', roam: 'Roam: Sodium Drive', race: 'Race: Redline Ritual', arena: 'Arena: Overkill Radio' }[t], (b) => { a.setMusic(t); one(TB, b); });
slide(M, 'energy', 'Energy', 0, 1, 0.8); slide(M, 'music', 'Music', 0, 1, 0.7); slide(M, 'sfx', 'Effects', 0, 1, 0.9); btn($('musx'), 'Duck', () => a.duck(0.7, 1)); btn($('musx'), 'Pause menu', (b) => { (g as { paused: boolean }).paused = !g.paused; b.classList.toggle('on', g.paused); });
// ---------------------------------------------------------------- place, traffic, weather
const map = $('map') as HTMLCanvasElement, mc = map.getContext('2d')!, at = { x: 0, y: 1, z: -6 }; const R = 60; let flat = true;
const poke = (e: PointerEvent) => { const r = map.getBoundingClientRect(); at.x = ((e.clientX - r.left) / r.width - 0.5) * 2 * R; at.z = ((e.clientY - r.top) / r.height - 0.5) * 2 * R / (r.width / r.height); flat = false; }; map.onpointerdown = (e) => { map.setPointerCapture(e.pointerId); poke(e); a.unlock(); a.play(last, { pos: { ...at }, vol: val.vol, rate: val.rate }); }; map.onpointermove = (e) => { if (e.buttons) poke(e); };
slide($('fx'), 'vol', 'Loudness', 0, 1.5, 1); slide($('fx'), 'rate', 'Pitch', 0.4, 2, 1); btn($('fx'), 'Play in the middle', () => { flat = true; at.x = 0; at.z = -6; a.play(last, { vol: val.vol, rate: val.rate }); });
interface Pass extends OtherCar { left: number } const cars: Pass[] = []; let nid = 100;
const pass = (o: Partial<Pass>, x: number, v: number) => { const id = nid++; cars.push({ id, pos: { x, y: 0.5, z: v > 0 ? -140 : 140 }, vel: { x: 0, y: 0, z: v }, rpm: 0.6, load: 0.7, big: false, left: 9, ...o }); };
btn($('cars'), 'Pod drives by', () => pass({}, 4, 26)); btn($('cars'), 'Truck drives by', () => pass({ big: true, rpm: 0.55 }, -5, 24)); btn($('cars'), 'Rival drives by', () => pass({ voice: 'tuner', rpm: 0.85, load: 1 }, 3, -62)); btn($('cars'), 'Five at once', () => { for (let i = 0; i < 5; i++) pass({ voice: ['muscle', 'tuner', 'buggy', 'diesel', 'muscle@1.24'][i], rpm: 0.7 + i * 0.05, load: 1 }, (i - 2) * 4, -48 - i * 4); });
for (const [id, t, v] of [['rain', 'Rain', 0], ['gale', 'Storm wind', 0], ['city', 'City hum', 0], ['time', 'Time speed', 1]] as const) slide($('wx'), id, t, id === 'time' ? 0.1 : 0, 1, v);
// ---------------------------------------------------------------- effects
let last = 'crash_med'; const G: [string, RegExp][] = [['Crashes', /^(crash|debris|tyre_pop|spark)/], ['Things you smash', /^(glass|wood|plastic|sign|pole|bin|concrete|cardboard|foliage|water|splash|bowl)/], ['Big moments', /^(explosion|shock|crane|cable|collapse|thunder|alarm|parcel_boom|ball)/], ['Driving', /^(whoosh|land|susp|backfire|blowoff|gear|boost|horn|siren|eject|slowmo|hook|musicbox)/], ['Score and race', /^(score|chain|mayhem|count|go|lap|finish|task|applause)/], ['Power-ups', /^(powerup|magnet|giant|parcel|powerdown|zap)/], ['Menus', /^ui/]], left = new Set(Object.keys(SOUNDS));
for (const [title, re] of G) { const h = document.createElement('h3'), d = document.createElement('div'); h.textContent = title; d.className = 'pads'; $('names').append(h, d); for (const n of [...left]) if (re.test(n)) { left.delete(n); btn(d, n.replace(/_/g, ' '), () => { last = n; a.play(n, { pos: flat ? undefined : { ...at }, vol: val.vol, rate: val.rate }); }); } }
for (const n of left) btn($('names'), n, () => { last = n; a.play(n); });
$('go').onclick = () => a.unlock();
// ---------------------------------------------------------------- frame
const sc = $('scope') as HTMLCanvasElement, sx = sc.getContext('2d')!; let t0 = 0, db = -90; const F = new Float32Array(1024), T = new Float32Array(2048);
function frame(t: number): void {
  requestAnimationFrame(frame); dt = Math.min(0.1, (t - t0) / 1000 || 1 / 60); t0 = t; if ((window as any).__hold) return; tick(dt); draw();
}
function tick(d: number): void {
  dt = d; g.time.real += d; g.time.scale = val.time; settings.v.music = val.music; settings.v.sfx = val.sfx; a.setMusicEnergy(val.energy); a.setTimeScale(val.time); a.setListener({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 });
  if (!running) a.setEngine(null, voice); else if (auto) a.setEngine(drive(), voice); else { state.rpm = val.rpm; state.load = val.load; state.gear = Math.round(val.gear); state.speed = val.speed; state.boost = val.boost; state.skid = val.skid; state.scrape = val.scrape; state.wet = val.wet; a.setEngine(state, voice); }
  for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; c.pos.z += c.vel.z * d * val.time; c.left -= d; if (c.left < 0) cars.splice(i, 1); } a.setOthers(cars); a.parts.engines?.weather(val.rain, val.gale, val.city); a.update!(d * val.time, d, 0);
}
function draw(): void {
  const P = a.parts, m = P.meter; $('go').textContent = a.ready ? 'Sound is on' : a.state === 'running' ? 'Loading sounds' : a.state === 'none' || a.state === 'off' ? 'No sound here' : 'Turn sound on'; $('go').classList.toggle('on', a.ready); $('vc').textContent = String(P.voices?.active ?? 0);
  if (m) { m.getFloatTimeDomainData(T); let s = 0; for (const x of T) s += x * x; const v = 10 * Math.log10(s / T.length + 1e-9); db += (v - db) * (v > db ? 0.5 : 0.1); $('lvl').textContent = db.toFixed(0); $('sq').textContent = P.squash().toFixed(1); m.getFloatFrequencyData(F); const w = (sc.width = sc.clientWidth), h = (sc.height = sc.clientHeight), rate = P.ctx!.sampleRate / 2048; for (let x = 0; x < w; x += 3) { const f = 40 * Math.pow(400, x / w), y = Math.max(0, (F[Math.min(1023, Math.round(f / rate))] + 95) / 80) * h; sx.fillStyle = x < w * 0.35 ? '#ff9a3c' : x < w * 0.7 ? '#29e0ff' : '#ff2e9a'; sx.fillRect(x, h - y, 2, y); } }
  const w = (map.width = map.clientWidth), h = (map.height = map.clientHeight), k = w / 2 / R; mc.strokeStyle = '#2c2c58'; for (const r of [10, 30, 60]) { mc.beginPath(); mc.arc(w / 2, h / 2, r * k, 0, 7); mc.stroke(); } mc.fillStyle = '#ff9a3c'; mc.beginPath(); mc.moveTo(w / 2, h / 2 - 11); mc.lineTo(w / 2 + 7, h / 2 + 8); mc.lineTo(w / 2 - 7, h / 2 + 8); mc.fill();
  mc.fillStyle = '#29e0ff'; mc.beginPath(); mc.arc(w / 2 + at.x * k, h / 2 + at.z * k, 6, 0, 7); mc.fill(); mc.fillStyle = '#ff2e9a'; for (const c of cars) mc.fillRect(w / 2 + c.pos.x * k - 3, h / 2 + c.pos.z * k - 5, 6, 10);
}
requestAnimationFrame(frame);
(window as any).__audio = { a, g, events, val, up, tick, cars, pass, setVoice: (v: string, on = true) => { voice = v; running = on; auto = false; }, play: (n: string, o?: object) => a.play(n, o as never) };
